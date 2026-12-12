import {pilotSpeech} from "./pilot-speech.js?v=0a356342a3";
import {buildChoices,assemble} from "./build-call.js?v=0a356342a3";
import {situations,drawSituation} from "../data/situations.js?v=0a356342a3";
import {spokenExample,spokenPilotCall} from "./phraseology.js?v=0a356342a3";
import {runwayPlan,runwayNumber} from "../data/runways.js?v=0a356342a3";
import {localClips} from "./voice.js?v=0a356342a3";
import {welcome,library,bindTraining} from "./training.js?v=0a356342a3";
import {createMapScene} from "./map-scene.js?v=0a356342a3";
// Squawk School Radio Trainer — v3 Full-Screen Glass Cockpit Controller.
// Hub: Callsign setup, natural multi-voice selector, Random Flight Generator, smooth in-place filtering,
//      and research-backed Real-World Slang Decoder.
// Active Flight: True 100dvh full-screen 3D cockpit with floating COM1 bar, G1000/ForeFlight-style GPS
//      moving map (with magenta Direct-To line + Class D ring), floating ATC subtitle, and an ALWAYS-VISIBLE
//      bottom thumb dock (Hold-to-Talk PTT, compact Tap-to-Build drawer, Type bar, Retry Call & Continue).

import { whenUnlocked } from "../../js/gate.js?v=0a356342a3";
import { esc } from "../../js/core/util.js?v=0a356342a3";
import { createAirport, FEET_PER_UNIT, randomWeather } from "../data/airports.js?v=0a356342a3";
import { journey,secondLeg,MISSION_CATALOG, generateRandomMission, pickAmbientChatter } from "../data/missions.js?v=0a356342a3";
import { AIRCRAFT_TYPES, buildCallsign, randomTail, sanitizeTail, speakRunway } from "./callsign.js?v=0a356342a3";
import { createRadioAudio } from "./audio.js?v=0a356342a3";
import {speechHints} from "./radio-lexicon.js?v=0a356342a3";
import { interpretTransmission,evaluateTransmission, createSpeechRecognizer } from "./evaluator.js?v=0a356342a3";
import { createAirportScene } from "./scene3d.js?v=0a356342a3";
import { createAirportDiagram } from "./diagram.js?v=0a356342a3";
import { termify, initTermPopovers } from "./terms.js?v=0a356342a3";

const STORE_KEY = "sqs.radio.v1";

const SLANG_REFERENCE = [
  {
    hear: `"Contact ground point seven" / "Tower eighteen-one"`,
    mean: `Real-world KSQR shorthand for Squawk Ground 121.7 MHz and Squawk Tower 118.1 MHz. Ground drops "121", Tower drops the leading "1" and "point".`,
    reply: `Good reply: "Ground point seven, Skyhawk 2SP" or "118.1, 2SP"`,
  },
  {
    hear: `"Aircraft calling, standby" vs. "Skyhawk 2SP, standby"`,
    mean: `14 CFR 91.130 Class C rule at KSQR: hearing YOUR callsign establishes two-way comms unless instructed to remain outside. "Aircraft calling, standby" does NOT — stay clear of the charted airspace.`,
    reply: `Check both the shelf and the surface area. Comply with any instruction to remain outside.`,
  },
  {
    hear: `"Ready for departure" (NOT "ready for takeoff")`,
    mean: `Practice saying “ready for departure” to distinguish the request from a takeoff clearance.`,
    reply: `Good call: "Holding short Runway 28 Right at Mike, ready for departure."`,
  },
  {
    hear: `"Cleared for the option" / "Make short approach"`,
    mean: `"The option" lets you do touch-and-go, stop-and-go, low approach, or full stop. "Short approach" = turn base early; always say "Unable" if uncomfortable!`,
    reply: `Good reply: "Runway 28 Right, cleared for the option, 2SP" (or "Unable short approach")`,
  },
  {
    hear: `"Traffic 11 o'clock, 2 miles" / "Extend downwind"`,
    mean: `Tower is pointing out nearby aircraft or spacing you behind landing traffic. Never just say "Roger" to a traffic advisory.`,
    reply: `Good reply: "Traffic in sight" or "Negative contact, looking" · "Extend downwind, 2SP"`,
  },
  {
    hear: `"Clear of the active" / "With the numbers" / "With you"`,
    mean: `Common real-world pilot habits to hear and recognize — but avoid copying! Always state the runway number (Runway 30), ATIS letter, and skip filler words.`,
    reply: `Sharp habit: "Clear of Runway 30 on Alpha", "with Information Bravo", add "student pilot" anytime for slower pace.`,
  },
];

const course=[...MISSION_CATALOG].sort((a,b)=>a.order-b.order);
const HUB_GROUPS = [
  {
    kind: "nontowered",
    title: "Squawk Field (KSQF)",
    sub: "Non-towered · CTAF 122.8",
    desc: "Listen for traffic and announce your position on the CTAF. This field uses right traffic for the active runway.",
  },
  {
    kind: "towered",
    title: "Squawk Regional (KSQR) & towered airports",
    sub: "Class D · C · B",
    desc: "Tune COM1 yourself. Ground handles taxi, Tower controls the runway, and Approach or Departure may handle you in the air.",
  },
  {kind:"journey",title:"Cross-country",sub:"CTAF to tower",desc:"Put both airports together in one flight."},
];

function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        runways:{field:runwayNumber(parsed.runways?.field,30),tower:runwayNumber(parsed.runways?.tower,28)},
        tail: sanitizeTail(parsed.tail || "N172SP"),
        type: parsed.type || "Skyhawk",
        realism: parsed.realism === "real" ? "real" : "guided",
        inputMode: parsed.inputMode || "ptt", // "ptt" | "builder" | "type"
        filter: parsed.filter || "all",
        voice: parsed.voice || "auto",
        mode: parsed.mode || (parsed.realism==="real"?"practice":"learn"),
        situationHistory:Array.isArray(parsed.situationHistory)?parsed.situationHistory:[],natural:parsed.natural ?? true,drills:parsed.drills || {}, resume:parsed.resume, rate:parsed.rate || 1, tap:!!parsed.tap,
        lighting:parsed.lighting || "dusk",haze:!!parsed.haze,radioVolume:parsed.radioVolume??1,trafficVolume:parsed.trafficVolume??1,
        light:!!parsed.light,clean:!!parsed.clean,left:!!parsed.left,weak:parsed.weak || [],
        missions: migrateMissions(parsed.missions || {}),
      };
    }
  } catch (e) {}
  return {
    runways:{field:30,tower:28},
    tail: "N172SP",
    type: "Skyhawk",
    realism: "guided",
    inputMode: "ptt",
    filter: "all",
    voice: "auto",
    natural:true,
    missions: {}, lighting:"dusk",radioVolume:1,trafficVolume:1,mode:"learn", drills:{}, rate:1, weak:[],
  };
}

// v7 renamed the practice airports; carry old progress over to the new mission ids.
function migrateMissions(m) {
  const out = {};
  for (const [k, v] of Object.entries(m || {})) out[k.replace(/^kboi-/, "sqr-").replace(/^keul-/, "sqf-")] = v;
  return out;
}

function saveStore(st) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(st)); } catch (e) {}
}

function shuffleWithSeed(arr, seedStr) {
  const out = [...arr];
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  for (let i = out.length - 1; i > 0; i--) {
    h ^= h << 13; h ^= h >>> 17; h ^= h << 5;
    const j = Math.abs(h) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const main = document.getElementById("radio-main");
const hubBtn = document.getElementById("rd-hub-btn");
const muteBtn = document.getElementById("rd-mute-btn");
const brandLink = document.getElementById("rd-brand-link");
const toastEl = document.getElementById("toast");

const clips=localClips();
window.addEventListener("pagehide",()=>clips.clear());
const audio = createRadioAudio();
const recognizer = pilotSpeech(createSpeechRecognizer());
const store = loadStore();
audio.setPreferredVoice(store.voice);
audio.setNatural(store.natural);
// Default gracefully to Tap-to-Build only if voice recognition isn't supported and user hasn't picked
if (!recognizer.supported && store.inputMode === "ptt") {
  store.inputMode = "builder";
}

let activeCleanup = null;
let toastTimer = null;

function showToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2400);
}

function setMutedUI() {
  const m = audio.isMuted();
  muteBtn.textContent = m ? "Muted" : "Audio";
  muteBtn.setAttribute("aria-pressed", m ? "true" : "false");
}
muteBtn.addEventListener("click", () => {
  audio.unlock();
  audio.setMuted(!audio.isMuted());
  setMutedUI();
});

hubBtn.addEventListener("click", () => renderHub());
brandLink.addEventListener("click", (e) => {
  e.preventDefault();
  renderHub();
});

function clearActive() {
  clips.stop();
  document.body.classList.remove("in-sim");
  audio.stop();
  recognizer.cancel();
  audio.setMicActive(false);
  if (activeCleanup) {
    try { activeCleanup(); } catch (e) {}
    activeCleanup = null;
  }
}

// ==================== HUB VIEW ====================
function renderHub() {
  clearActive();
  clips.clear();
  hubBtn.hidden = true;
  document.title = "Radio Trainer · Squawk School";
  window.scrollTo({ top: 0, behavior: "instant" });



  const voiceNote = !audio.speechSupported()
    ? "This browser can't speak ATC voices. Every transmission is shown as text instead."
    : "Tap Preview to check audio. On iPhone or iPad, adjust media volume while it plays and check the selected speaker. Older devices may need Silent Mode off.";
  const micNote = "Test your microphone below. You can edit the transcript, build your call from phrases or type it.";

  main.innerHTML = `
    <div class="rd-hub">
      ${welcome(store)}
      <div class="rd-setup">
        <section aria-label="Aircraft callsign">
          <span class="label">Your aircraft callsign</span>
          <div class="rd-cs-row">
            <select class="rd-cs-select" id="rd-cs-type" aria-label="Aircraft type">
              ${AIRCRAFT_TYPES.map((t) => `<option value="${esc(t.id)}" ${t.id === store.type ? "selected" : ""}>${esc(t.label)}</option>`).join("")}
            </select>
            <input class="rd-cs-input" id="rd-cs-tail" value="${esc(store.tail)}" maxlength="6" autocapitalize="characters" autocorrect="off" spellcheck="false" aria-label="Tail number" placeholder="N172SP">
            <button type="button" class="rd-cs-rand" id="rd-cs-rand">Random tail</button>
          </div>
          <div class="rd-cs-preview" id="rd-cs-preview"></div>
        </section>

        <section aria-label="Realism and voice">
          <span class="label">Guidance and voices</span>
          <div class="rd-natural"><label><input id="natural" type="checkbox" ${store.natural?"checked":""}> Natural voices</label><button class="rd-mini-btn" id="natural-test">Preview</button></div>
          <p class="rd-realism-desc" id="natural-caption"><a href="https://huggingface.co/kyutai/pocket-tts-without-voice-cloning" target="_blank" rel="noopener">Pocket TTS</a> by Kyutai voices ATC with Marius. Pilots use separate voices. Select Clear audio to remove the radio effects. Your device fills in for missing recordings.</p>
          <div class="chips" role="group" aria-label="Realism mode">
            ${["learn","practice","checkride"].map(mode=>`<button type="button" class="chip ${store.mode===mode?"on":""}" data-realism="${mode}">${mode}</button>`).join("")}
          </div>
          <p class="rd-realism-desc" id="rd-realism-desc"></p>
          <div class="rd-voice-row">
            <select class="rd-voice-select" id="rd-voice-sel" aria-label="ATC voice"></select>
            <button type="button" class="rd-mini-btn" id="rd-voice-test">Test voice</button>
          </div>
          <p class="rd-realism-desc">${esc(voiceNote)}</p>
          <p class="rd-realism-desc">${esc(micNote)}</p>
        </section>
      </div>

      ${library(store)}
      ${HUB_GROUPS.map((g) => `
        <section class="rd-group" aria-label="${esc(g.title)}">
          <div class="list-head">
            <span class="label">${esc(g.title)}</span>
            <span class="pct">${esc(g.sub)}</span>
          </div>
          <p class="rd-group-desc">${termify(g.desc)}</p>
          <div class="rd-missions" data-group="${esc(g.kind)}"></div>
        </section>
      `).join("")}

      <p class="rd-fict">Fictional practice airports. Check current publications and review local procedures with your instructor.</p>
      <section class="rd-gen" aria-label="Random flight generator">
        <div class="rd-gen-copy">
          <span class="label acc">Random flight</span>
          <h3>Try a surprise flight</h3>
          <p>${termify("New weather, altitudes and traffic every time, with surprises like a hold short or a go-around. Best after you've flown the missions above.")}</p>
        </div>
        <div class="rd-gen-acts">
          <button type="button" class="btn pri" data-gen="nontowered">Random non-towered</button>
          <button type="button" class="btn" data-gen="towered">Random towered</button>
        </div>
      </section>

      <section class="rd-slang-sec">
        <div class="list-head">
          <span class="label">What you'll actually hear</span>
          <span class="pct">AIM · AC 90-66C · P/CG</span>
        </div>
        <div class="rd-slang-grid">
          ${SLANG_REFERENCE.map((s) => `
            <div class="rd-slang-item">
              <div class="rd-slang-hear">${esc(s.hear)}</div>
              <div class="rd-slang-mean">${termify(s.mean)}</div>
              <div class="rd-slang-reply">${esc(s.reply)}</div>
            </div>
          `).join("")}
        </div>
      </section>
    </div>
  `;

  function singles(host) {
    host.querySelectorAll("details").forEach(d=>d.remove());
    const cs=buildCallsign(store.tail,store.type);
    for (const meta of [...MISSION_CATALOG.filter(m=>m!==journey),secondLeg].sort((a,b)=>a.order-b.order)) {
      const group=document.createElement("details");
      group.className="rd-prefs";
      const plan=runwayPlan(meta.airportId,store.runways);
      group.innerHTML="<summary>"+esc(plan.text(meta.title))+"</summary>";
      const run=plan.scenario(meta.build(cs,randomWeather(meta.airportId),store.realism));
      for(const step of run.steps.filter(s=>s.evalSpec && s.hint && (!meta.arrival || ["following","transponder","traffic","release"].includes(s.id)))) {
        const btn=document.createElement("button");
        btn.className="rd-answer";
        btn.textContent=(store.weak.includes(meta.id+"/"+step.id)?"Review · ":"")+step.prompt;
        btn.onclick=()=>{audio.unlock();startMission(meta,null,step.id)};
        group.append(btn);
      }
      host.append(group);
    }
  }
  const preview=main.querySelector(".rd-airframe");
  import("../../js/views/hero172.js?v=0a356342a3").then(m=>{if(preview.isConnected)m.mountHero172(preview,true)});
  main.querySelector("#random-situation").onclick=startRandomSituation;
  main.querySelectorAll("[data-situation]").forEach(b=>b.onclick=()=>{
    audio.unlock();
    startMission(situations.find(m=>m.id===b.dataset.situation));
  });
  bindTraining({main,store,audio,save:saveStore,launch:startMission,home:renderHub,hub:hubBtn,recognizer,singles,onRunwayChange:()=>{renderMissionGrid();if(!main.querySelector("#single-list").hidden) singles(main.querySelector("#single-list"));}});
  const tailInput = main.querySelector("#rd-cs-tail");
  const typeSelect = main.querySelector("#rd-cs-type");
  const randBtn = main.querySelector("#rd-cs-rand");
  const previewEl = main.querySelector("#rd-cs-preview");
  const realismDesc = main.querySelector("#rd-realism-desc");
  const voiceSel = main.querySelector("#rd-voice-sel");
  const voiceTest = main.querySelector("#rd-voice-test");

  function populateVoices() {
    const list = audio.getRankedVoices();
    voiceSel.innerHTML = `<option value="auto">Auto (Best natural multi-voice)</option>` +
      list.map((v) => `<option value="${esc(v.name)}" ${v.name === store.voice ? "selected" : ""}>${esc(v.name)} (${esc(v.lang)})</option>`).join("");
    if (store.voice !== "auto" && !list.some((v) => v.name === store.voice)) {
      voiceSel.value = "auto";
    }
  }
  populateVoices();
  audio.onVoicesReady(() => { if (main.contains(voiceSel)) populateVoices(); });

  voiceSel.addEventListener("change", () => {
    store.voice = voiceSel.value;
    audio.setPreferredVoice(store.voice);
    saveStore(store);
  });

  voiceTest.addEventListener("click", () => {
    audio.unlock();
    const c = buildCallsign(store.tail, store.type);
    audio.speak({
      text: `${c.abbrevTts}, Squawk Tower, runway ${speakRunway(store.runways.tower)} right, cleared for takeoff.`,
      role: "tower",
      realism: store.realism, speed:store.rate, clean:store.clean,
    });
  });

  function refreshCallsignPreview() {
    const c = buildCallsign(store.tail, store.type);
    main.querySelector("#profile").textContent=c.displayFull+" · "+store.mode;
    previewEl.innerHTML = `
      <span class="mono">Initial call (full · AIM 4-2-4)</span>
      <div><b>"${esc(c.fullSpoken)}"</b></div>
      <div>After ATC abbreviates: <b>"${esc(c.abbrevSpoken)}"</b></div>
    `;
  }

  function refreshRealismDesc() {
    realismDesc.textContent = store.mode==="checkride"?"Hints unlock after a missed call. Full examples and Build are off." :
      store.realism === "real"
        ? `Faster ATC with real-world shorthand ("tower eighteen-one", "ground point seven"). The transcript stays hidden until you tap Show, and there's no amber route guide.`
        : `Calm ATC, full frequencies, the transcript on screen, and an amber route guide on the 3D view and map.`;
  }

  function renderMissionGrid() {
    main.querySelectorAll(".rd-missions[data-group]").forEach((grid) => {
      const list = course.filter(m=>(m===journey?"journey":m.kind)===grid.dataset.group);
      grid.innerHTML = list.map((m) => {
        const plan=runwayPlan(m.airportId,store.runways);
        const hist = store.missions[m.id];
        const statTxt = hist?.done ? `Flown · best ${hist.bestScore}%` : `${m.duration}`;
        return `
          <div class="rd-flight-row"><div class="rd-mcard" role="button" tabindex="0" data-mission="${esc(m.id)}">
            <div class="rd-mhead">
              <span class="tag ${m.level === "Start here" ? "acc" : ""}">${String(course.indexOf(m)+1).padStart(2,"0")} · ${esc(m.level)}</span>
              <span class="mono faint">${esc(m.airportId)}</span>
            </div>
            <h3>${esc(plan.text(m.title))}</h3>
            <p>${esc(plan.text(m.short))}</p>
            <div class="rd-skills">
              ${m.skills.map((sk) => `<span class="rd-skill">${esc(plan.text(sk))}</span>`).join("")}
            </div>
            <div class="rd-mfoot">
              <span class="rd-mstat ${hist?.done ? "done" : ""}">${esc(statTxt)}</span>
              <span class="rd-mgo">Start</span>
            </div>
          </div>
          <button class="rd-share" type="button" data-share="${esc(m.id)}" aria-label="Copy link to ${esc(plan.text(m.title))}" title="Copy flight link">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 15V3m-4 4 4-4 4 4M6 10H4v11h16V10h-2"/>
            </svg>
          </button></div>
        `;
      }).join("");
    });

    main.querySelectorAll("[data-mission]").forEach((card) => {
      const go = (e) => {
        if (e.target.closest("[data-rterm]")) return;
        audio.unlock();
        const meta = MISSION_CATALOG.find((x) => x.id === card.dataset.mission);
        if (meta) startMission(meta);
      };
      card.addEventListener("click", go);
      card.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(e); } });
    });
    main.querySelectorAll("[data-share]").forEach(button=>{
      button.onclick=async ()=>{
        const link=new URL("?flight="+encodeURIComponent(button.dataset.share),location.href);
        try {
          await navigator.clipboard.writeText(link.href);
          showToast("Link copied");
        } catch {window.prompt("Copy this flight link",link.href)}
      };
    });
  }

  refreshCallsignPreview();
  refreshRealismDesc();
  renderMissionGrid();
  tailInput.addEventListener("input", () => {
    const raw = tailInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    tailInput.value = raw;
    if (raw.length >= 3) {
      store.tail = sanitizeTail(raw);
      saveStore(store);
      refreshCallsignPreview();
    }
  });
  tailInput.addEventListener("blur", () => {
    store.tail = sanitizeTail(tailInput.value);
    tailInput.value = store.tail;
    saveStore(store);
    refreshCallsignPreview();
  });

  typeSelect.addEventListener("change", () => {
    store.type = typeSelect.value;
    saveStore(store);
    refreshCallsignPreview();
  });

  randBtn.addEventListener("click", () => {
    store.tail = randomTail(store.tail);
    tailInput.value = store.tail;
    saveStore(store);
    refreshCallsignPreview();
    showToast(`Callsign set to ${store.tail}`);
  });

  main.querySelectorAll("[data-realism]").forEach((btn) => {
    btn.addEventListener("click", () => {
      store.mode = btn.dataset.realism;
      store.realism = store.mode==="learn"?"guided":"real";
      refreshCallsignPreview();
      saveStore(store);
      main.querySelectorAll("[data-realism]").forEach((b) => b.classList.toggle("on", b === btn));
      refreshRealismDesc();
    });
  });

  main.querySelectorAll("[data-gen]").forEach((btn) => {
    btn.addEventListener("click", () => {
      audio.unlock();
      const scope = btn.dataset.gen;
      const randomMeta = generateRandomMission(scope);
      randomMeta.randomScope = scope;
      startMission(randomMeta);
    });
  });
}

// ==================== FULL-SCREEN GLASS COCKPIT ====================
function skillReport(attempts) {
  const groups=new Map();
  for(const a of attempts) for(const c of a.checks) {
    const name=/Callsign/i.test(c.label)?"Identification":/runway|hold short|cross |taxiway|taxi route/i.test(c.label)?"Runways & taxi":/altitude|position|downwind|base|final/i.test(c.label)?"Position":/freq|ATIS/i.test(c.label)?"Frequencies & ATIS":"Message details";
    const counts=groups.get(name) || [0,0];
    counts[0]+=Number(c.ok);
    counts[1]++;
    groups.set(name,counts);
  }
  return [...groups].sort((a,b)=>a[1][0]/a[1][1]-b[1][0]/b[1][1]).map(([name,[ok,n]])=>
    `<div class="rd-skill-row"><span>${esc(name)}</span><progress aria-label="${esc(name)}" value="${ok}" max="${n}"></progress><span class="mono">${ok}/${n}</span></div>`).join("");
}

function startRandomSituation() {
  audio.unlock();
  const meta=drawSituation(store);
  saveStore(store);
  const key=meta.airportId==="KSQF"?"field":"tower";
  startMission(meta,null,null,null,{runways:{...store.runways,[key]:1+Math.floor(Math.random()*36)}});
}

function startMission(meta, resume=null, single=null, carry=null, restart=null) {
  if(!carry) clips.clear();
  if (resume?.arrival) meta=secondLeg;
  let unable=resume?.unable || single?.startsWith("normal-") || false;
  clearActive();
  if (!meta) return renderHub();

  const runways=resume ? (resume.runways || {field:30,tower:28}) : restart?.runways || carry?.runways || {...store.runways};
  const plan=runwayPlan(meta.airportId,runways);
  const airport=createAirport(meta.airportId,runways);
  const callsign = buildCallsign(store.tail, store.type);
  const weather = restart?.weather || resume?.weather || randomWeather(meta.airportId,airport);
  // Builds are re-run when the pilot SAYS a different intention (touch and go / full stop) for a circuit.
  // A seeded Math.random keeps any randomized parts of a mission identical between rebuilds.
  const runSeed = restart?.seed ?? resume?.seed ?? ((Math.random() * 2 ** 31) | 0);
  function buildRun(intents,contact) {
    const orig = Math.random;
    let h = runSeed;
    Math.random = () => {
      h = (h + 0x6d2b79f5) | 0;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    try {
      return plan.scenario(meta.build(callsign, weather, store.realism, { intents, unable, contact }));
    } finally {
      Math.random = orig;
    }
  }
  const replayLap=Number(single?.match(/-l(\d+)-/)?.[1] || 0);
  const run = buildRun(resume?.intents || Array(replayLap).fill("tng"));
  for (const [key,ft] of Object.entries(run.altitudeOverride || {})) {
    airport.nodes[key].altFt=ft;
    airport.nodes[key].y=ft/FEET_PER_UNIT;
  }
  let previousMessage=null;
  if (single) {
    const selected=run.steps.find(s=>s.id===single);
    if (!selected) return renderHub();
    for (const item of run.steps) {
      if (item===selected) break;
      const end=item.replyPath?.at(-1) || item.choices?.find(c=>c.correct)?.path?.at(-1);
      if (end) run.startNode=end;
      previousMessage=item.atcReply || item.atcConfirm || item.arrivalAtc || item.broadcast || previousMessage;
    }
    run.startFreq=airport.freqs[selected.freqKey]?.freq || run.startFreq;
    run.steps=[{...selected,atcReply:null,atcConfirm:null,decide:false}];
  }

  document.body.classList.add("in-sim");
  document.title = `${plan.text(meta.title)} · Radio · Squawk School`;

  const state = {
    runways, stepIdx: 0,
    nodeId: run.startNode,
    activeFreq: run.startFreq,
    abbrevAllowed: false,
    showTranscript: store.realism !== "real",
    showHint: false,
    retryHint: "",
    lastAtc: null,
    lastChannel:null,
    atcAlert: false,
    feedback: null,
    radioLog: [],
    selectedSlots: {},
    voiceDraft: "",
    pttLive: false,
    moving: false,
    attempts: [],
    incursions: 0,
    tipsCollected: new Set(),
    freqWarning: null,
    waitingForContinue: false,
    pendingExchange: null,
    modal: null, // null | "diagram" | "kneeboard" | "log"
    kb: { atis: "", rwy: "", taxi: "", hold: "", freq: "" },
    intents: [],
    tngCount: 0,
    voiceFail: false,
    lastHeard: "",
    editHeard: false,
    lastRef: "",
  };

  if (carry) {
    state.attempts=carry.attempts;
    state.radioLog=carry.radioLog;
    state.incursions=carry.incursions;
    state.tipsCollected=carry.tipsCollected;
  }
  if (resume) {
    for(const key of ["nodeId","activeFreq","abbrevAllowed","attempts","incursions","radioLog","kb","intents","tngCount","lastAtc"]) state[key]=resume[key];
    state.tipsCollected=new Set(resume.tips);
    for (const a of state.attempts) delete a.clip;
  }
  if (single) state.abbrevAllowed=!!previousMessage?.setsAbbrev;
  const freqEntries = Object.entries(airport.freqs);

  main.innerHTML = `
    <div class="fs-app" id="fs-app" data-mode="${esc(store.mode)}">
      <!-- Layer 0: Full-bleed 3D World -->
      <div class="fs-canvas" id="fs-canvas"></div>

      <!-- Layer 1: Slim Floating Top Bar -->
      <div class="fs-top">
        <div class="fs-pillrow">
          <button type="button" class="fs-iconbtn" id="fs-exit" title="Back to Missions" aria-label="Leave flight">← <span class="fs-desk-only">Radio</span></button>
          <button class="fs-iconbtn" id="fs-reset" title="Restart lesson" aria-label="Restart lesson">↺ <span class="fs-desk-only">Restart</span></button>
          <span class="fs-iconbtn" id="fs-step-pill" style="pointer-events:none">1/${run.steps.length}</span>
        </div>

        <div class="fs-com" aria-label="COM1 Radio">
          <span class="rd-com-led" id="fs-led"></span>
          ${freqEntries.map(([key, f]) => `
            <button type="button" class="fs-freq ${f.freq === state.activeFreq ? "on" : ""}" data-freq="${esc(f.freq)}" data-fkey="${esc(key)}" aria-label="${esc(f.label)} ${esc(f.freq)}" aria-pressed="${f.freq===state.activeFreq}">
              <span>${esc(f.short)}</span><b>${esc(f.freq)}</b>
            </button>
          `).join("")}
        </div>

        <div class="fs-pillrow">
          <details class="fs-tools"><summary class="fs-iconbtn" aria-label="More flight tools">•••</summary>
            <div class="fs-tool-list">
            <button type="button" class="fs-iconbtn" id="fs-kb-btn">Kneeboard</button>
          <button type="button" class="fs-iconbtn" id="fs-log-btn" title="Radio log">Radio log</button>
          <button type="button" class="fs-iconbtn muted" id="fs-mute-btn" aria-pressed="${audio.isMuted() ? "true" : "false"}" title="Toggle VHF audio">${audio.isMuted() ? "Unmute" : "Mute"}</button></div></details>
        </div>
      </div>

      <!-- Layer 2: Floating ForeFlight/G1000-style GPS Moving Map -->
      <div class="fs-gps" id="fs-gps" role="button" tabindex="0" title="Tap to expand Airport Diagram / GPS">
        <div class="fs-gps-head">
          <span class="fs-gps-cs">${esc(airport.id)} · <span class="fs-gps-ac-full">${esc(callsign.displayFull)}</span><span class="fs-gps-ac-short">${esc(callsign.tail)}</span></span>
          <span id="fs-gps-mode">GPS</span>
        </div>
        <div class="fs-gps-map" id="fs-gps-map"></div>
        <div class="fs-gps-telem" id="fs-gps-telem">HDG ---° · --- FT</div>
        <div class="fs-gps-loc" id="fs-gps-loc"></div>
      </div>

      <div class="fs-console"><div class="fs-flow">
      <!-- Floating Speaker Focus Camera Badge (visible when camera pans to Tower or speaking aircraft) -->
      <button type="button" class="fs-spk-pill" id="fs-spk-pill" hidden></button>

      <!-- Layer 3: Floating ATC Live Radio Subtitle -->
      <div class="fs-atc" id="fs-atc" hidden></div>

      <!-- Layer 4: Always-Visible Bottom Cockpit Dock -->
      <div class="fs-dock" id="fs-dock"></div></div>
      <div class="fs-action-bar"></div></div>

      <!-- Layer 5: Floating Modal Sheet (Full GPS Diagram / Kneeboard / Radio Log) -->
      <div class="fs-modal-bg" id="fs-modal-bg" hidden>
        <div class="fs-modal" id="fs-modal">
          <div class="fs-modal-head">
            <span class="label" id="fs-modal-title">Airport Diagram</span>
            <button type="button" class="rd-mini-btn" id="fs-modal-close">Close ✕</button>
          </div>
          <div class="fs-modal-body" id="fs-modal-body"></div>
        </div>
      </div>
    </div>
  `;

  const canvasHost = main.querySelector("#fs-canvas");
  const gpsMapHost = main.querySelector("#fs-gps-map");
  const gpsTelemEl = main.querySelector("#fs-gps-telem");
  const gpsLocEl = main.querySelector("#fs-gps-loc");
  const gpsModeEl = main.querySelector("#fs-gps-mode");
  const spkPillEl = main.querySelector("#fs-spk-pill");
  const stepPillEl = main.querySelector("#fs-step-pill");
  const ledEl = main.querySelector("#fs-led");
  const atcEl = main.querySelector("#fs-atc");
  const dockEl = main.querySelector("#fs-dock");
  const fsMuteBtn = main.querySelector("#fs-mute-btn");
  const modalBg = main.querySelector("#fs-modal-bg");
  const modalTitle = main.querySelector("#fs-modal-title");
  const modalBody = main.querySelector("#fs-modal-body");

  let scene3d;
  if (!store.light) {
    try { scene3d=createAirportScene(canvasHost,airport,{...weather,lighting:store.lighting,haze:store.haze,lowWing:["Archer","Warrior","Cherokee"].includes(callsign.type)}); }
    catch (e) { showToast("3D unavailable. Switched to the airport map."); }
  }
  if (!scene3d) {
    scene3d=createMapScene(canvasHost,airport);
  }
  const panel=main.querySelector(".fs-console");
  const flow=panel.querySelector(".fs-flow");
  const actions=panel.querySelector(".fs-action-bar");
  actions.classList.toggle("rd-left",!!store.left);
  const miniGps = createAirportDiagram(gpsMapHost, airport, { compact: true });
  let fullDiagInstance = null;
  let speakerReturnTimer = null;
  let activeSpeakerMsg = null;

  scene3d.placeAtNode(state.nodeId);
  scene3d.setTraffic(resume?.traffic || run.initialTraffic || []);
  miniGps.setTraffic(scene3d.getTrafficPositions());

  scene3d.setSpeakerFocusListener((focus) => {
    if (!spkPillEl) return;
    if (focus) {
      spkPillEl.hidden = false;
      spkPillEl.className = `fs-spk-pill ${focus.type === "traffic" ? "traffic" : "tower"}`;
      if (focus.type === "traffic") {
        // Where is it relative to you (clock position + distance), and what it means for you.
        const own = scene3d.getState();
        const tp = scene3d.getTrafficPositions().find((t) => t.label === focus.label) || null;
        let where = "";
        if (tp) {
          const brg = (Math.atan2(tp.x - own.x, -(tp.z - own.z)) * 180) / Math.PI;
          const rel = (((brg - own.hdg) % 360) + 360) % 360;
          const clock = Math.round(rel / 30) % 12 || 12;
          const nm = miniGps.unitsToNm(Math.hypot(tp.x - own.x, tp.z - own.z));
          where = ` · ${clock} o'clock, ${nm < 0.95 ? nm.toFixed(1) : Math.round(nm)} NM`;
        }
        const cue = (activeSpeakerMsg && activeSpeakerMsg.cue) || "Find it on the GPS (yellow) and out the window. If it will reach the runway before you, follow it and keep your spacing.";

        spkPillEl.innerHTML = `<span class="fs-spk-who">${esc(focus.label)}${where}</span><span class="fs-spk-cue">${esc(cue)}</span><span class="fs-spk-back">Return to aircraft</span>`;
      } else {
        spkPillEl.textContent = `${focus.label} · Return to aircraft`;
      }
    } else {
      spkPillEl.hidden = true;
    }
  });

  const toolsMenu=main.querySelector(".fs-tools");
  main.querySelector("#fs-app").addEventListener("click",e=>{
    if (!e.target.closest(".fs-tools summary")) toolsMenu.open=false;
  });
  main.querySelector("#fs-gps").onkeydown=e=>{
    if(e.key==="Enter" || e.key===" ") {e.preventDefault();e.stopPropagation();openModal("diagram")}
  };

  spkPillEl.addEventListener("click", () => {
    clearTimeout(speakerReturnTimer);
    activeSpeakerMsg = null;
    scene3d.clearSpeakerFocus();
    miniGps.setActiveSpeaker(null);
    if (fullDiagInstance) fullDiagInstance.setActiveSpeaker(null);
  });

  function computeDisplayAlt(sceneState) {
    const node = airport.nodes[state.nodeId];
    if (!sceneState.moving && node) {
      if (run.altitudeOverride && run.altitudeOverride[state.nodeId] != null) {
        return run.altitudeOverride[state.nodeId];
      }
      if (node.altFt != null) return node.altFt;
      if (node.ground) return airport.elevation;
    }
    return sceneState.onGround ? airport.elevation : Math.round(airport.elevation + sceneState.y * FEET_PER_UNIT);
  }

  function syncHud() {
    const s = scene3d.getState();
    const liveTraffic = scene3d.getTrafficPositions();
    miniGps.setTraffic(liveTraffic);
    miniGps.updateOwnship(s.x, s.z, s.hdg, s.onGround);
    if (fullDiagInstance) {
      fullDiagInstance.setTraffic(liveTraffic);
      fullDiagInstance.updateOwnship(s.x, s.z, s.hdg, s.onGround);
    }

    let node = airport.nodes[state.nodeId];
    // While flying a leg, caption the GPS with the nearest point on the path being flown.
    if (state.moving && state.movePath && state.movePath.length) {
      let best = Infinity;
      for (const id of state.movePath) {
        const n = airport.nodes[id];
        if (!n || !n.area) continue;
        const d = Math.hypot(n.x - s.x, n.z - s.z);
        if (d < best) { best = d; node = n; }
      }
    }
    const altFt = computeDisplayAlt(s);
    const hdgStr = String(Math.round(((s.hdg % 360) + 360) % 360) || 360).padStart(3, "0");
    const threshold=airport.runways[0];
    const dx=threshold.x2-threshold.x1, dz=threshold.z2-threshold.z1;
    const length=Math.hypot(dx,dz);
    const x=s.x-threshold.x2, z=s.z-threshold.z2;
    const along=(dx*x+dz*z)/length;
    const final=!s.onGround && along>0 && Math.abs(dx*z-dz*x)<2*length &&
      (dx*Math.sin(s.hdg*Math.PI/180)-dz*Math.cos(s.hdg*Math.PI/180))<-.97*length;
    const exactDistNm=final ? along/90 : !s.moving ? node?.distNm : null;
    const gps = miniGps.getGpsInfo(s.x, s.z, s.onGround, exactDistNm);

    gpsModeEl.textContent = "Map";
    if (!s.onGround) {
      gpsTelemEl.innerHTML = `<em>${gps.distNm.toFixed(1)} NM · ${final?"FINAL":String(gps.brg).padStart(3, "0")+"°"}</em><span>${altFt.toLocaleString()} FT</span>`;
    } else {
      gpsTelemEl.innerHTML = `<span>HDG ${hdgStr}°</span><span>${altFt.toLocaleString()} FT</span>`;
    }
    gpsLocEl.textContent = node ? node.area : "";
  }
  syncHud();
  const syncInterval = setInterval(syncHud, 120);

  // Top bar actions
  const exitFlight = main.querySelector("#fs-exit");
  const returnToLab = () => { location.href = "../#/flight"; };
  if (meta.fromLab) {
    exitFlight.textContent = "← Lab";
    exitFlight.title = "Return to Flight Lab";
    exitFlight.setAttribute("aria-label", exitFlight.title);
  }
  exitFlight.onclick = meta.fromLab ? returnToLab : () => renderHub();
  fsMuteBtn.addEventListener("click", () => {
    audio.unlock();
    audio.setMuted(!audio.isMuted());
    const m = audio.isMuted();
    fsMuteBtn.textContent = m ? "Unmute" : "Mute";
    fsMuteBtn.setAttribute("aria-pressed", m ? "true" : "false");
    setMutedUI();
  });

  // Modals: Full GPS Diagram, Kneeboard, Radio Log
  function openModal(kind) {
    state.modal = kind;
    modalBg.hidden = false;
    fullDiagInstance = null;

    if (kind === "reset") {
      modalTitle.textContent="Restart lesson?";
      modalBody.innerHTML='<p>Start this '+(single?"call":"flight")+' over and clear this attempt. Your completed flights and best scores stay saved.</p><div class="btns mt"><button class="btn pri" id="confirm-reset">Restart lesson</button><button class="btn" id="cancel-reset">Keep flying</button></div>';
      modalBody.querySelector("#cancel-reset").onclick=closeModal;
      modalBody.querySelector("#confirm-reset").onclick=restartLesson;
      modalBody.querySelector("#cancel-reset").focus();
    } else if (kind === "diagram") {
      modalTitle.textContent = `${airport.id} · ${airport.name} — GPS & Airport Diagram`;
      modalBody.innerHTML = `<div class="fs-modal-diag" id="fs-modal-diag"></div>`;
      fullDiagInstance = createAirportDiagram(modalBody.querySelector("#fs-modal-diag"), airport, { compact: false });
      fullDiagInstance.setTraffic(scene3d.getTrafficPositions());
      const step = currentStep();
      const showGuide = store.realism === "guided" && step && step.routeHint;
      fullDiagInstance.setRouteHint(showGuide ? step.routeHint : []);
      const s = scene3d.getState();
      fullDiagInstance.updateOwnship(s.x, s.z, s.hdg, s.onGround);
      if (activeSpeakerMsg) fullDiagInstance.setActiveSpeaker(activeSpeakerMsg);
    } else if (kind === "kneeboard") {
      modalTitle.textContent = "Kneeboard Scratchpad";
      modalBody.innerHTML = `
        <div class="rd-kb-grid">
          <div class="rd-kb-cell"><label for="kb-atis">ATIS</label><input id="kb-atis" maxlength="6" value="${esc(state.kb.atis)}" placeholder="${airport.type === "towered" ? "B" : "AWOS"}"></div>
          <div class="rd-kb-cell"><label for="kb-rwy">RWY</label><input id="kb-rwy" maxlength="5" value="${esc(state.kb.rwy)}" placeholder="${esc(airport.activeRunway)}"></div>
          <div class="rd-kb-cell"><label for="kb-taxi">TAXI</label><input id="kb-taxi" maxlength="10" value="${esc(state.kb.taxi)}" placeholder="${airport.type === "towered" ? "B, F" : "A"}"></div>
          <div class="rd-kb-cell"><label for="kb-hold">HOLD</label><input id="kb-hold" maxlength="6" value="${esc(state.kb.hold)}" placeholder="${airport.activeRunway}"></div>
          <div class="rd-kb-cell"><label for="kb-freq">NEXT</label><input id="kb-freq" maxlength="7" value="${esc(state.kb.freq)}" placeholder="${airport.type === "towered" ? "118.1" : "122.8"}"></div>
        </div>
        <p class="dim" style="font-size:13.5px;margin:12px 0 0">Jot clearances here just like on a cockpit kneeboard — saved for this flight.</p>
      `;
      ["atis", "rwy", "taxi", "hold", "freq"].forEach((k) => {
        const inp = modalBody.querySelector(`#kb-${k}`);
        inp.addEventListener("input", () => { state.kb[k] = inp.value; });
      });
    } else if (kind === "log") {
      modalTitle.textContent = `Radio Log (${state.radioLog.length})`;
      modalBody.innerHTML = state.radioLog.length
        ? `<div class="rd-loglist">${state.radioLog.map((item) => `<div class="rd-logitem ${esc(item.kind)}"><span class="rd-logwho">${esc(item.who)}</span>${esc(item.text)}</div>`).join("")}</div>`
        : `<p class="dim" style="margin:0">No radio transmissions logged yet.</p>`;
    }
  }
  function closeModal() {
    state.modal = null;
    modalBg.hidden = true;
    fullDiagInstance = null;
  }

  function restartLesson() {
    const firstLeg=meta===secondLeg && !single;
    startMission(firstLeg?journey:meta,null,single,null,firstLeg?{runways}:{runways,weather,seed:runSeed});
  }
  main.querySelector("#fs-reset").onclick=()=>openModal("reset");
  main.querySelector("#fs-gps").addEventListener("click", () => openModal("diagram"));
  main.querySelector("#fs-kb-btn").addEventListener("click", () => openModal("kneeboard"));
  main.querySelector("#fs-log-btn").addEventListener("click", () => openModal("log"));
  main.querySelector("#fs-modal-close").addEventListener("click", closeModal);
  modalBg.addEventListener("click", (e) => { if (e.target === modalBg) closeModal(); });

  // Frequency tuning
  function getFreqMeta(freq) {
    return Object.values(airport.freqs).find((f) => f.freq === freq);
  }
  function getFreqKeyByFreq(freq) {
    const entry = Object.entries(airport.freqs).find(([, f]) => f.freq === freq);
    return entry ? entry[0] : null;
  }

  function tuneFreq(freq, { quiet = false } = {}) {
    if (freq===state.activeFreq && receiving) return;
    if (state.activeFreq!==freq) {
      if(airport.type==="towered" && (state.moving || state.pendingExchange?.busy || state.pttLive ||
          (receiving && (state.waitingForContinue || currentStep()?.arrivalAtc)))) {
        showToast("Finish the current step before changing COM1.");
        return;
      }
      state.abbrevAllowed=false;
      audio.stop();
      // If a student switches early and comes back, retain the original
      // instruction for Replay without broadcasting it on another channel.
      if(state.lastAtc)state.lastChannel={freq:state.activeFreq,msg:state.lastAtc};
      state.lastAtc=state.lastChannel?.freq===freq?state.lastChannel.msg:null;
      renderAtcPill();
    }
    state.activeFreq = freq;
    state.freqWarning = null;
    const fm = getFreqMeta(freq);
    main.querySelectorAll(".fs-freq").forEach((b) => {
      b.classList.toggle("on", b.dataset.freq === freq);
      b.setAttribute("aria-pressed",String(b.dataset.freq===freq));
      b.classList.remove("need");
    });
    if (!quiet) {
      audio.playKeyDown();
      showToast(`COM1 ${freq} · ${fm ? fm.label : ""}`);
    }
    const step = currentStep();
    if (step && step.kind === "listen" && airport.freqs[step.freqKey]?.freq === freq && step.broadcast) {
      playBroadcast(step.broadcast);
    }
    renderDock();
  }
  main.querySelectorAll(".fs-freq").forEach((b) => {
    b.addEventListener("click", () => { audio.unlock(); tuneFreq(b.dataset.freq); });
  });

  function currentStep() {
    return run.steps[state.stepIdx] || null;
  }

  function addLog(who, text, kind = "atc") {
    state.radioLog.unshift({ who, text, kind });
  }

  function beginSpeakerVisualFocus(msg) {
    clearTimeout(speakerReturnTimer);
    activeSpeakerMsg = msg;
    // Highlight speaker on GPS and smoothly pan 3D camera toward Tower or speaking aircraft
    // (skip panning if our aircraft is currently flying/taxiing so we don't yank camera away mid-maneuver)
    miniGps.setActiveSpeaker(msg);
    if (fullDiagInstance) fullDiagInstance.setActiveSpeaker(msg);
    // Keep the approach, runway and holding position visible during critical calls.
    const node=airport.nodes[state.nodeId];
    const protect=state.moving || node?.onRunway || /^(final|short_fin|hs_|base_|wide_base|go_around)/.test(state.nodeId);
    if (!protect) scene3d.focusSpeaker(msg);
    else scene3d.clearSpeakerFocus();
  }

  function endSpeakerVisualFocus(holdMs = 700) {
    clearTimeout(speakerReturnTimer);
    speakerReturnTimer = setTimeout(() => {
      activeSpeakerMsg = null;
      scene3d.clearSpeakerFocus();
      miniGps.setActiveSpeaker(null);
      if (fullDiagInstance) fullDiagInstance.setActiveSpeaker(null);
    }, holdMs);
  }

  let receiving=null;
  async function waitForRadio() {
    while (dockEl.isConnected && receiving) await receiving;
    return dockEl.isConnected;
  }
  function playBroadcast(msg, { alert = false, slow=false } = {}) {
    if (!msg) return Promise.resolve();
    state.lastAtc = msg;
    state.voiceFail = false;
    state.atcAlert = alert;
    if (msg.setsAbbrev) state.abbrevAllowed = true;
    addLog(msg.speaker, msg.text, alert ? "warn" : "atc");
    renderAtcPill();
    beginSpeakerVisualFocus(msg);
    const muted = audio.isMuted();
    const playback=audio.speak({
      text: msg.tts || spokenExample(msg.text),
      role: msg.voiceRole || msg.role || "ground",
      realism: store.realism, speed:slow ? .75 : store.rate, clean:store.clean,
      volume:/traffic|ambient/.test(msg.voiceRole||msg.role)?store.trafficVolume:store.radioVolume,
      onStart: () => { ledEl.className = "rd-com-led rx"; },
      onNoVoice: () => {
        if (!state.voiceFail) {
          state.voiceFail = true;
          state.showTranscript = true;
          renderAtcPill();
          showToast("Audio unavailable. Tap Replay to try again.");
        }
      },
      onEnd: () => {
        ledEl.className = "rd-com-led";
        // If muted (speech resolves instantly), still show the speaker camera for 2.2s so you see who talked!
        endSpeakerVisualFocus(muted ? 2200 : 750);
      },
    });
    receiving=playback;
    playback.then(()=>{ if(receiving===playback) receiving=null; });
    return playback;
  }

  function renderAtcPill() {
    if (!state.lastAtc) {
      atcEl.hidden = true;
      return;
    }
    atcEl.hidden = false;
    atcEl.className = `fs-atc${state.atcAlert ? " alert" : ""}`;
    atcEl.innerHTML = `
      <div class="fs-atc-head">
        <span class="fs-atc-spk">${esc(state.lastAtc.speaker.split(" · ")[0])}</span>
        <div class="fs-atc-acts">
          <button type="button" class="rd-mini-btn" id="fs-sayagain" title="Replay (R)">↻ Replay</button>
          <button type="button" class="rd-mini-btn" id="fs-toggletxt">${state.showTranscript ? "Hide" : "Show"}</button>
        </div>
      </div>
      ${state.showTranscript
        ? `<p class="fs-atc-txt">"${esc(state.lastAtc.text)}"</p>`
        : `<div class="fs-atc-hid">Ear training: tap <b>Show</b> to read it</div>`
      }
      ${state.voiceFail ? `<div class="fs-atc-hid">Tap Replay to restart audio. Check media volume and the selected speaker.</div>` : ""}
    `;
    atcEl.querySelector("#fs-sayagain").addEventListener("click", () => {
      audio.unlock();
      if(!state.pendingExchange?.speaking && !(state.pendingExchange?.busy && currentStep()?.replyPath)) playBroadcast(state.lastAtc, { alert: state.atcAlert });
    });
    atcEl.querySelector("#fs-toggletxt").addEventListener("click", () => {
      state.showTranscript = !state.showTranscript;
      renderAtcPill();
    });
  }

  function updateRouteHint() {
    const step = currentStep();
    const showGuide = store.realism === "guided" && step && step.routeHint;
    scene3d.setRouteHint(showGuide ? step.routeHint : []);
    miniGps.setRouteHint(showGuide ? step.routeHint : []);
    if (fullDiagInstance) fullDiagInstance.setRouteHint(showGuide ? step.routeHint : []);
  }

  function enterStep(idx) {
    state.stepIdx = idx;
    state.selectedSlots = {};
    state.buildIndex=0;
    state.voiceDraft = "";
    state.reviewVoice = false;
    state.showHint = false;
    state.retryHint = "";
    state.feedback = null;
    state.freqWarning = null;
    state.waitingForContinue = false;
    state.pendingExchange = null;
    state.lastHeard = "";
    state.interpreted="";
    state.alternatives = [];
    state.editHeard = false;
    state.partial=null;

    stepPillEl.textContent = `${Math.min(idx + 1, run.steps.length)}/${run.steps.length}`;

    if (idx >= run.steps.length) {
      finishMission();
      return;
    }

    const step = currentStep();
    if(step.stageTraffic) {
      scene3d.setTraffic(step.stageTraffic);
      miniGps.setTraffic(scene3d.getTrafficPositions());
    }
    if (!single && !meta.isRandom && !meta.situation) {
      const {nodeId,activeFreq,abbrevAllowed,attempts,incursions,radioLog,kb,intents,tngCount,lastAtc}=state;
      store.resume=JSON.parse(JSON.stringify({id:meta.id,runways,arrival:!!meta.arrival,unable,seed:runSeed,weather,stepId:step.id,stepIdx:idx,nodeId,activeFreq,abbrevAllowed,attempts,incursions,radioLog,kb,intents,tngCount,lastAtc,tips:[...state.tipsCollected],traffic:scene3d.getTrafficPositions().map(t=>({...t,model:t.kind}))}));
      saveStore(store);
    }
    updateRouteHint();
    syncHud();

    if (step.kind==="transmit" && !receiving && !single) {
      atcEl.hidden=true;
    }
    if (step.kind === "listen" && step.broadcast) {
      const needFreq = airport.freqs[step.freqKey]?.freq;
      if (needFreq && state.activeFreq === needFreq && !audio.needsTap()) {
        playBroadcast(step.broadcast);
      }
    }

    renderDock();
  }

  function retryCurrentStep() {
    audio.stop();
    state.editHeard = false;
    state.selectedSlots = {};
    state.buildIndex=0;
    state.voiceDraft = "";
    state.feedback = null;
    state.waitingForContinue = false;
    state.pendingExchange = null;
    renderDock();
  }

  async function proceedFromPassedStep() {
    if (!state.waitingForContinue) return;
    const pending = state.pendingExchange;
    if (pending) {
      await pending.play();
      if (!dockEl.isConnected || pending !== state.pendingExchange) return;
    }
    enterStep(state.stepIdx + 1);
  }

  function checkCorrectFreq(step) {
    if (!step.freqKey) return true;
    const expected = airport.freqs[step.freqKey];
    if (!expected || state.activeFreq === expected.freq) return true;

    audio.playAlert("warn");
    state.freqWarning = `Tuned to ${state.activeFreq} — switch COM1 to ${expected.label} (${expected.freq})!`;
    const btn = main.querySelector(`.fs-freq[data-freq="${CSS.escape(expected.freq)}"]`);
    if (btn) btn.classList.add("need");
    renderDock();
    return false;
  }

  function handlePilotTransmission(rawText,voice=false,built=null,localResult=null) {
    const step = currentStep();
    if (!step || (step.kind !== "transmit" && step.kind !== "readback")) return;
    if (!rawText || !rawText.trim()) {
      showToast("Speak or build your call first.");
      return;
    }
    if (!checkCorrectFreq(step)) return;

    if (dockEl.querySelector("#hear-example[data-playing],#hear-built[data-playing]")) audio.stop();
    if (audio.isTransmitting() && !audio.isMuted() && airport.type === "nontowered") {
      audio.playAlert("warn");
      state.feedback = {
        kind: "warn",
        title: "Stepped on transmission!",
        body: `Wait for the squelch tail on ${airport.freqs?.ctaf?.freq || "122.8"} before keying your mic (AIM 4-2-2).`,
        checklist: [],
        tips: [],
      };
      renderDock();
      return;
    }

    // The pilot voice supplies its own key click and squelch.
    if (voice) {
      audio.playKeyDown();
      setTimeout(() => audio.playSquelchTail(0.1), 160);
    }


    state.lastHeard = rawText;
    const decline=step.id==="readback-option" && /\bunable\b/i.test(rawText);
    const partial=state.partial && !state.editHeard && !/\b(?:tower|approach|ground)\b/i.test(rawText);
    const gradingText=partial?state.partial+" "+rawText:rawText;
    const spec=decline?{callsign:true,allowAbbrev:true,keywords:[{label:"Unable",any:["unable"],critical:true}]}:step.evalSpec;
    const alternatives=voice ? state.alternatives : [];
    const interpreted=interpretTransmission(rawText,spec,{voice,airport,alternatives});
    state.interpreted=interpreted.toLowerCase()!==rawText.toLowerCase()?interpreted:"";
    const res = evaluateTransmission(gradingText, spec, {
      voice,alternatives,
      callsign,
      weather,
      airport,
      abbrevAllowed: state.abbrevAllowed,
    });

    // For the beta, let the pilot verify uncertain words before an attempt is logged.
    // The decoder never sees the grader, correct response or runway assignment.
    if(localResult && (localResult.confidence<0.65 || !res.passed) && !res.sayAgain){
      state.reviewVoice=true;
      state.voiceDraft=rawText;
      renderDock();
      return;
    }
    // Tapped phrases are unambiguous, even where speech grading permits
    // partial information. Let the student repair just the missed part.
    if(built){
      const checks=built.map((slot,i)=>({label:slot.label,ok:slot.valid.includes(state.selectedSlots[i]),critical:true}));
      const missed=checks.filter(x=>!x.ok);
      if(missed.length){
        state.buildIndex=checks.findIndex(x=>!x.ok);
        const first=built[state.buildIndex];
        Object.assign(res,{passed:false,perfect:false,needsReadback:true,checklist:checks,
          retryHint:res.retryHint || first.tip,score:Math.round(100*(1-missed.length/checks.length)),missingCritical:missed.map(x=>x.label),
          summary:"Check "+missed.map(x=>x.label.toLowerCase()).join(", ")+".",
          polishTips:[first.tip||"Compare your selection with the situation or the last radio call. Change the highlighted part and try again."]});
      }
    }
    if (res.sayAgain || /\b(?:speak slower|speak more slowly|say slowly)\b/i.test(rawText)) {
      const slow=!res.sayAgain;
      state.feedback = {
        kind: "ok",
        title: airport.type==="towered"?"Asked ATC to say again":"Listen again",
        body: state.lastAtc?(slow?"Replaying at a slower pace.":res.polishTips[0]):"No transmission to replay on this frequency.",
        checklist: [],
        tips: [],
      };
      renderDock();
      if (state.lastAtc) playBroadcast(state.lastAtc,{slow});
      return;
    }

    if (!built && step.evalSpec.altitude && airport.type==="towered" && res.missingCritical.length===1 && res.missingCritical[0].startsWith("Altitude") && !partial && !state.editHeard && !/\b(?:thousand|hundred|[0-9],[0-9]{3}|[0-9]{4})\b/i.test(rawText)) {
      state.partial=rawText;
      state.feedback={kind:"warn",title:"Clarify altitude",body:"Respond with your altitude and callsign.",checklist:[],tips:[]};
      addLog(callsign.displayFull+" (YOU)",rawText,"pilot");
      renderDock();
      playBroadcast({role:step.freqKey,speaker:airport.freqs[step.freqKey].label,text:callsign.fullSpoken+", say altitude."});
      return;
    }
    if(partial && res.passed) {
      const identified=evaluateTransmission(rawText,{callsign:true,allowAbbrev:true},{callsign,weather,airport,voice});
      if(!identified.passed) {
        showToast("Include your callsign with your altitude.");
        return;
      }
      res.score=Math.min(res.score,90);
      res.perfect=false;
      res.summary="Altitude clarification received. Include altitude on the initial call next time.";
    }
    if (res.passed && spec.trafficReport==="sequence" && !single) {
      // Reuse the flight seed so weather, runway and subsequent events stay put.
      run.steps=buildRun(state.intents,res.contact).steps;
      stepPillEl.textContent=(state.stepIdx+1)+"/"+run.steps.length;
    }
    const previous = state.attempts.at(-1);
    const editing = state.editHeard && previous?.step === step.id;
    if(!partial) state.partial=null;
    if (editing) {
      state.attempts.pop();
      const index = state.radioLog.findIndex(x=>x.kind==="pilot");
      if (index>=0) state.radioLog.splice(index,1);
    }
    state.editHeard = false;
    addLog(callsign.displayFull+" (YOU)", rawText, "pilot");
    state.attempts.push({ voice,clip:editing?previous.clip:voice?state.clip:null,arrival:!!meta.arrival,step:step.id, text:rawText, example:currentStep().hint, original:editing ? previous.original : rawText,
      score:res.score, passed:res.passed, checks:res.checklist, notes:res.polishTips, critical:res.needsReadback });

    // Keep the cue available while editing the transcript or changing input modes.
    state.showHint = false;
    state.retryHint = res.passed ? "" : res.retryHint || (step.kind==="readback"
      ? `${step.prompt} Replay the instruction and listen for the items marked ✗.`
      : `${step.prompt} Keep the parts marked ✓ and add the missing details in your next call.`);
    if (res.needsReadback) {
      audio.playAlert("warn");
      state.feedback = {
        kind: "bad",
        title: step.kind === "readback" ? "Check your readback" : "Try again",
        body: res.summary,
        checklist: res.checklist,
        tips: res.polishTips,
      };
      renderDock();
      if (step.readbackChallenge) {
        playBroadcast(step.readbackChallenge, { alert: true });
      }
      return;
    }

    if (!res.passed) {
      audio.playAlert("warn");
      state.feedback = {
        kind: "warn",
        title: "Try once more",
        body: res.summary,
        checklist: res.checklist,
        tips: res.polishTips,
      };
      renderDock();
      return;
    }

    // Spoken intentions pick what happens next: rebuild the rest of the flight for this circuit.
    let liveStep = currentStep();
    if (!single && step.id==="readback-option") {
      unable=decline;
      run.steps=buildRun(state.intents).steps;
      liveStep=currentStep();
      if (decline) liveStep.atcReply={role:"tower",speaker:"Squawk Tower",text:callsign.abbrevSpoken+", roger. Cancel option clearance. Extend downwind, I will call your base."};
      stepPillEl.textContent=(state.stepIdx+1)+"/"+run.steps.length;
    }
    const decides = step.decide || (step.evalSpec?.keywords || []).some((k) => k && k.intent && !k.optional);
    if (decides && !single) {
      const lap = step.lap || 0;
      const want = res.intent || "full";
      if ((state.intents[lap] || "full") !== want) {
        state.intents = state.intents.slice(0, lap);
        state.intents[lap] = want;
        const fresh = buildRun(state.intents);
        const ni = fresh.steps.findIndex((x) => x.id === step.id);
        if (ni >= 0) {
          run.steps = fresh.steps;
          state.stepIdx = ni;
          liveStep = run.steps[ni];
          stepPillEl.textContent = `${ni + 1}/${run.steps.length}`;
        }
      }
      if (!res.intent) {
        state.tipsCollected.add(`Say your intentions on ${airport.type === "nontowered" ? "final (AIM 4-1-9)" : "initial contact and when Tower asks"}: "full stop" or "touch and go". Without it the call can't score 100%, and the trainer assumed a full stop.`);
      }
    }

    const reply = single ? null : liveStep.atcReply || liveStep.atcConfirm;
    state.feedback = {
      kind: "ok",
      title: res.perfect ? "Excellent" : "Good call",
      score: res.score,
      body: res.summary,
      checklist: res.checklist,
      tips: res.polishTips,
    };
    state.waitingForContinue = true;

    // Speak accepted Build and Type calls immediately. Continue and automatic
    // advance share one exchange, including calls that have no ATC response.
    const readAloud=!voice && store.inputMode!=="ptt" && !audio.isMuted() && store.radioVolume>0;
    let playback;
    const current=()=>dockEl.isConnected && state.pendingExchange===pending;
    async function speakPilot() {
      if(!readAloud)return;
      if(receiving)await waitForRadio();
      if(!current() || audio.isMuted())return;
      pending.speaking=true;
      try {
        await audio.speak({text:spokenPilotCall(rawText,callsign),role:"pilot",
          speed:store.rate,volume:store.radioVolume,clean:store.clean,
          onStart:()=>{ledEl.className="rd-com-led tx"},
          onNoVoice:()=>showToast("Pilot voice unavailable. Your call is shown on screen.")});
      } finally {
        pending.speaking=false;
        ledEl.classList.remove("tx");
      }
    }
    async function finishExchange() {
      await pilotDone;
      if (reply && current() && liveStep.replyPath && state.nodeId!==liveStep.replyPath.at(-1)) {
        // The approach progresses only after the pilot has acknowledged
        // "continue". A failed readback or a replay never advances position.
        state.movePath=liveStep.replyPath;
        state.moving=true;
        scene3d.clearSpeakerFocus();
        renderDock();
        await new Promise(onDone=>scene3d.animateToNodes(liveStep.replyPath,{onDone}));
        if(!current())return;
        state.nodeId=liveStep.replyPath.at(-1);
        state.moving=false;
        renderDock();
        syncHud();
      }
      if(reply && current())await playBroadcast(reply);
      pending.busy=false;
    }
    const pending = (reply || readAloud) ? {busy:true,play:()=>playback??=finishExchange()} : null;
    state.pendingExchange = pending;
    renderDock();
    const pilotDone=speakPilot().then(()=>{if(!reply && pending)pending.busy=false});
    if (reply && (res.perfect || liveStep.replyPath)) {
      setTimeout(async () => {
        if (!dockEl.isConnected || state.pendingExchange !== pending) return;
        await pending.play();
        if (dockEl.isConnected && state.pendingExchange === pending && run.steps[state.stepIdx + 1]?.kind === "readback") {
          enterStep(state.stepIdx + 1);
        }
      }, 260);
    }
  }

  function handleTaxiChoice(choice) {
    if (state.moving) return;
    audio.unlock();

    if (!choice.correct) {
      if (choice.incursion) {
        state.incursions += 1;
        scene3d.flashIncursion();
        audio.playAlert("incursion");
      } else {
        audio.playAlert("warn");
      }
      if (choice.lesson) state.tipsCollected.add(choice.lesson);
      state.feedback = {
        kind: "bad",
        title: choice.incursion ? "Safety alert" : "Try another action",
        body: choice.lesson || "Check your clearance and GPS diagram before moving.",
        checklist: [],
        tips: [],
      };
      renderDock();
      if (choice.atcScold) playBroadcast(choice.atcScold, { alert: true });
      return;
    }

    clearTimeout(speakerReturnTimer);
    activeSpeakerMsg = null;
    scene3d.clearSpeakerFocus();
    miniGps.setActiveSpeaker(null);
    if (fullDiagInstance) fullDiagInstance.setActiveSpeaker(null);

    state.moving = true;
    state.movePath = choice.path || [];
    state.holding=state.movePath.length===1 && state.movePath[0]===state.nodeId;
    state.feedback = null;
    renderDock();

    const step = currentStep();
    if (step.tng) {
      state.tngCount += 1;
      showToast(`Touch-and-go ${state.tngCount}: power up and climb out.`);
    }
    if (!meta.situation && state.stepIdx+1<run.steps.length && !step.arrivalAtc && (store.realism === "real" || meta.isRandom) && Math.random() < 0.55) {
      const fk = getFreqKeyByFreq(state.activeFreq);
      const chatter = fk ? plan.scenario(pickAmbientChatter(airport.id, fk, (run.initialTraffic || []).map((t) => t.label))) : null;
      if (chatter?.spawn?.x != null && plan.delta) {
        const rad=plan.delta*Math.PI/180;
        for(const pos of [chatter.spawn,...chatter.spawn.path]) {
          if(typeof pos!=="object") continue;
          const {x,z}=pos;
          pos.x=x*Math.cos(rad)-z*Math.sin(rad);
          pos.z=x*Math.sin(rad)+z*Math.cos(rad);
          pos.hdg=(pos.hdg+plan.delta+360)%360;
        }
      }
      if (chatter) {
        setTimeout(() => {
          if (!dockEl.isConnected || currentStep()!==step || !state.moving || audio.isTransmitting()) return;
          // Anyone you hear is put in the scene and on the GPS where their call says they are.
          if (chatter.spawn) {
            if (state.ambientId && state.ambientId !== chatter.spawn.id) scene3d.removeTraffic(state.ambientId);
            state.ambientId = chatter.spawn.id;
            scene3d.addTraffic(chatter.spawn);
            miniGps.setTraffic(scene3d.getTrafficPositions());
          }
          playBroadcast(chatter);
        }, 750);
      }
    }

    const hasTrafficMoves = Array.isArray(choice.trafficMoves) && choice.trafficMoves.length > 0;
    let pendingAnims = hasTrafficMoves ? 2 : 1;
    const onAllDone = () => {
      pendingAnims--;
      if (pendingAnims > 0 || !dockEl.isConnected) return;
      state.moving = false;
      state.nodeId = choice.path[choice.path.length - 1];
      syncHud();
      if (step.arrivalAtc) {
        playBroadcast(step.arrivalAtc).then(() => {
          if (dockEl.isConnected) enterStep(state.stepIdx + 1);
        });
      } else if(receiving) {
        waitForRadio().then(active=>{if(active && currentStep()===step)enterStep(state.stepIdx+1)});
      } else {
        enterStep(state.stepIdx + 1);
      }
    };

    if(choice.path.length===1 && choice.path[0]===state.nodeId) onAllDone();
    else scene3d.animateToNodes(choice.path, { onDone: onAllDone });
    if (hasTrafficMoves) {
      scene3d.animateTraffic(choice.trafficMoves, { onDone: onAllDone });
    }
  }

  function buildPanel(step,slots) {
    const i=state.buildIndex||0,slot=slots[i],picks=state.selectedSlots;
    const opts=slot?shuffleWithSeed(slot.opts,`${runSeed}-${step.id}-${i}`):[];
    const parts=slots.map((s,n)=>picks[n]?`${n?esc(s.join):""}<button type="button" data-revise="${n}" class="fs-word ${i===n?"active":""}" aria-label="Change ${esc(s.label)} · ${esc(picks[n])}">${esc(picks[n])}</button>`:"").join("");
    return `<div class="fs-build-head">
        <span class="rd-slot-lab" tabindex="-1" aria-live="polite">${slot?`${i+1} / ${slots.length} · ${esc(slot.label)}`:"Review your call"}</span>
        ${parts?'<button type="button" class="rd-mini-btn" id="fs-clear-b">Clear</button>':""}
      </div>
      ${slot?`<div class="rd-slot-opts" role="group" aria-label="${esc(slot.label)}">
        ${opts.map(opt=>`<button type="button" class="rd-opt ${picks[i]===opt?"on":""}" aria-pressed="${picks[i]===opt}" data-slot="${i}" data-val="${esc(opt)}">${esc(opt)}</button>`).join("")}
      </div>`:""}
      ${parts?`<div class="fs-builder-foot">
        <p class="fs-builder-prev has">${parts}</p>
        <div class="fs-build-note">Tap a phrase to change it.${!slot?' <button type="button" class="rd-mini-btn" id="hear-built">Hear my call</button>':""}</div>
      </div>`:""}`;
  }

  function renderDock() {
    if(state.pttLive || (recognizer.local && recognizer.isListening())) {
      state.pttFinish=null;
      state.pttLive=false;
      clips.stop();
      recognizer.cancel();
      audio.setMicActive(false);
    }
    const step = currentStep();
    if (!step) return;

    // During a movement keep listening to the controller who issued it.
    const towered=airport.type==="towered";
    const channel=step.freqKey || (towered && step.kind==="taxi" &&
      run.steps.slice(0,state.stepIdx).findLast(s=>s.freqKey)?.freqKey);
    const freqNeeded = airport.freqs[channel];
    const wrongFreq = freqNeeded && state.activeFreq !== freqNeeded.freq;
    const tuneFirst=towered && wrongFreq && !state.waitingForContinue;
    if(tuneFirst) {
      const guide=store.mode==="learn";
      const roles={
        atis:"Listen for airport conditions and the information letter.",
        ground:"Call Ground for taxi instructions.",
        tower:"Tower handles the runway and traffic pattern.",
        departure:"Check in with Departure after Tower hands you off.",
        approach:"Call Approach before entering the airspace."
      };
      const prompt=step.kind==="readback"?"Acknowledge on the frequency that issued the instruction before switching.":
        step.kind==="taxi"?"Monitor the controller who issued the instruction while you move.":
        guide && roles[channel] ? roles[channel] : "Select the next station on COM1.";
      dockEl.innerHTML=`<div class="fs-cue"><div class="fs-cue-tag">COM1 · ${esc(state.activeFreq)}</div>
        <p class="fs-cue-txt">${esc(prompt)}${guide?" Tune "+esc(freqNeeded.label)+" ("+esc(freqNeeded.freq)+").":""}</p>
        ${guide?"":"<p class='fs-cue-txt'>"+esc(step.prompt)+"</p>"}</div>`;
      actions.replaceChildren();
      panel.dataset.phase="tune";
      panel.classList.remove("has-feedback","moving");
      flow.scrollTop=0;
      return;
    }

    const kindTags = {
      listen: "LISTEN",
      transmit: "Your call",
      readback: "Read back",
      taxi: airport.nodes[state.nodeId]?.ground ? "TAXI" : "FLY LEG",
    };

    let html = "";

    // Keep the verdict and the actual call visible. Detail is optional on a clean call.
    if (state.feedback) {
      const checks=state.feedback.checklist || [];
      const matched=checks.filter(c=>c.ok).length;
      const checksHtml=checks.length ? `<details class="fs-checklist" ${matched===checks.length?"":"open"}>
        <summary>${matched} of ${checks.length} items heard</summary>
        <ul>${checks.map(c=>`<li class="${c.ok?"matched":"missed"}">${c.ok?"✓":"✗"} ${esc(c.label)}</li>`).join("")}</ul>
      </details>` : "";
      const seenT = new Set();
      const heardHtml = state.lastHeard && (step.kind === "transmit" || step.kind === "readback")
        ? `<div class="fs-heard"><span class="mono">${state.attempts.at(-1)?.voice ? "Heard":"Your call"}</span><p>${esc(state.lastHeard)}</p>
            ${state.feedback.kind !== "ok" || state.feedback.title==="Good call" ? `<button type="button" class="rd-mini-btn" id="fs-edit-heard">Edit</button>` : ""}</div>`
        : "";
      html += `
        <div role="status" class="fs-fb ${esc(state.feedback.kind)}">
          <div><b>${esc(state.feedback.title)}${state.feedback.score != null ? " · "+state.feedback.score+"%" : ""}</b> ${state.feedback.title==="Excellent"?"":termify(state.feedback.body, seenT)}</div>
          ${heardHtml}
          ${checksHtml}
          ${state.interpreted?`<details class="fs-interpret"><summary>How the trainer read it</summary><p>${esc(state.interpreted)}</p></details>`:""}
          ${!state.waitingForContinue && state.alternatives?.length ? '<details><summary>Other transcripts</summary>'+state.alternatives.map((t,i)=>'<button class="rd-opt" data-alt="'+i+'">'+esc(t)+'</button>').join("")+'</details>' : ""}
          ${state.feedback.tips && state.feedback.tips.length
            ? `<ul class="fs-fb-tips">${state.feedback.tips.map((t) => `<li>${termify(t, seenT)}</li>`).join("")}</ul>`
            : ""}
          ${step.ref ? `<div class="fs-ref mono">${termify(step.ref, seenT)}</div>` : ""}
        </div>
      `;
    } else if (state.freqWarning || wrongFreq) {
      html += `
        <div class="fs-fb warn">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <span><b>Wrong frequency:</b> Switch COM1 to ${esc(freqNeeded.label)} (${esc(freqNeeded.freq)})</span>
            <button type="button" class="rd-mini-btn" id="fs-autotune">Tune ${esc(freqNeeded.freq)}</button>
          </div>
        </div>
      `;
    }

    // Build one part at a time, keeping the full call editable.
    const isComms = (step.kind === "transmit" || step.kind === "readback") && !state.waitingForContinue;
    const building=isComms && store.inputMode==="builder" && !state.editHeard && store.mode!=="checkride";
    const slots=building?buildChoices(step,callsign,airport,state.abbrevAllowed):null;
    if (building) html+=`<div class="fs-builder">${buildPanel(step,slots)}</div>`;

    if(isComms && state.reviewVoice){
      html+=`<form class="fs-review-call" id="fs-type-form">
        <label for="fs-type-in">Is this what you said?</label>
        <textarea id="fs-type-in" rows="4" autocapitalize="off" autocorrect="off" spellcheck="false">${esc(state.voiceDraft)}</textarea>
        <small>Check the transcript or record again. No score yet.</small>
        <button type="submit" class="btn pri">Grade this call</button>
      </form>`;
    } else if (isComms && (store.inputMode === "type" || state.editHeard || (store.mode==="checkride" && store.inputMode==="builder"))) {
      html += `
        <form class="fs-typeform" id="fs-type-form" autocomplete="off">
          <input type="text" id="fs-type-in" value="${esc(state.editHeard ? (state.interpreted || state.lastHeard) : state.voiceDraft)}" placeholder="Type your radio call..." aria-label="Type your radio call" autocapitalize="off" autocorrect="off" spellcheck="false">
          <button type="submit" class="btn pri">Transmit</button>
        </form>
      `;
    }

    // Live spoken draft bubble while using Voice PTT
    if (isComms && store.inputMode === "ptt" && state.voiceDraft && !state.reviewVoice && !state.feedback) {
      html += `<div class="fs-draft" id="fs-draft">"${esc(state.voiceDraft)}"</div>`;
    }

    // After a miss, offer one hint first. Full examples stay optional outside Checkride.
    const retry = isComms && state.retryHint;
    const example = isComms && step.hint && store.mode!=="checkride"
      ? `<p>“${esc(spokenExample(step.hint))}”</p><button type="button" class="rd-mini-btn" id="hear-example">Hear example</button>` : "";
    const help = retry
      ? `<p>${esc(retry)}</p>${example ? `<details><summary>Example call</summary>${example}</details>` : ""}`
      : example;
    const helpLabel = retry ? "Hint" : "Example";
    html += `
      <div class="fs-cue">
        <div class="fs-cue-top">
          <span class="fs-cue-tag">${esc(kindTags[step.kind] || "ACTION")}${freqNeeded ? ` · ${esc(freqNeeded.short)}` : ""}</span>
          ${help ? `<button type="button" class="rd-mini-btn${retry?" fs-retry-hint":""}" id="fs-hint-btn" aria-expanded="${state.showHint}" aria-controls="fs-call-help">
            ${retry ? `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9ZM9 20h6m-5 3h4"/></svg>` : ""}
            <span>${state.showHint ? "Hide "+helpLabel.toLowerCase() : helpLabel}</span>
          </button>` : ""}
        </div>
        <p class="fs-cue-txt">${termify(step.prompt)}</p>
        ${help ? `<div id="fs-call-help" class="fs-hint" ${state.showHint?"":"hidden"}>${help}</div>` : ""}
      </div>
    `;

    // Shared links and Flight Lab can open on a call before any tap in this page.
    const tapToPlay = step.kind === "listen" && step.broadcast && !wrongFreq && audio.needsTap();
    if (step.kind === "listen") {
      html += `
        <div class="fs-controls">
          ${tapToPlay ? "" : '<button type="button" class="fs-sidebtn" id="fs-listen-replay">↻ Replay</button>'}
          <button type="button" class="fs-sidebtn pri" id="fs-listen-next">${tapToPlay ? "▶ Play call" : esc(step.nextLabel || "Continue →")}</button>
        </div>
      `;
    } else if (step.kind === "taxi") {
      if (state.moving) {
        html += `
          <div class="fs-controls">
            <div class="fs-sidebtn" style="flex:1;display:flex;align-items:center;justify-content:center;color:var(--acc)">${state.holding?"Holding position…":airport.nodes[state.nodeId]?.ground ? "Taxiing…" : "Flying…"}</div>
            <button type="button" class="fs-sidebtn" id="fs-skip-anim" title="Jump to next checkpoint">Skip ⏭</button>
          </div>
        `;
      } else {
        const shuffledChoices = shuffleWithSeed(step.choices, `${meta.id}-${step.id}-${weather.atisCode}`);
        html += `
          <div class="fs-taxi-grid">
            ${shuffledChoices.map((ch, i) => `
              <button type="button" class="fs-taxi-btn" data-taxi-idx="${i}">
                <strong>${esc(ch.label)}</strong>
                <span>${esc(ch.detail || "")}</span>
              </button>
            `).join("")}
          </div>
        `;
      }
    } else if (step.replyPath && state.pendingExchange?.busy && state.nodeId===step.replyPath.at(-1)) {
      html += `<div class="fs-controls"><span class="fs-sidebtn">Listen to Tower</span></div>`;
    } else if (state.moving && step.replyPath) {
      html += `<div class="fs-controls"><span class="fs-sidebtn">Continuing on final…</span><button type="button" class="fs-sidebtn" id="fs-skip-anim">Skip ⏭</button></div>`;
    } else if (state.waitingForContinue) {
      html += `
        <div class="fs-controls">
          <button type="button" class="fs-sidebtn" id="fs-retry-btn">↻ Retry call</button>
          <button type="button" class="fs-sidebtn pri" id="fs-continue-btn">Continue →</button>
        </div>
      `;
    } else if(building) {
      html+=`<div class="fs-controls">
        ${recognizer.supported&&!recognizer.denied?'<button type="button" class="fs-sidebtn" data-inmode="ptt">Voice</button>':""}
        <button type="button" class="fs-sidebtn" data-inmode="type">Type</button>
        <button type="button" class="fs-sidebtn pri" id="fs-tx-b" ${slots.every((_,i)=>state.selectedSlots[i])?"":"disabled"}>Transmit</button>
      </div>`;
    } else {
      // Active Radio Call — Hold-to-Talk ALWAYS right at thumb level + instant Build/Type switches!
      html += `
        <div class="fs-controls">
          <button type="button" class="fs-ptt ${state.pttLive ? "live" : ""}" id="fs-ptt-btn" ${recognizer.supported && !recognizer.denied ? "" : "disabled"}>
            <span class="rd-ptt-dot"></span>
            <span>${
              !recognizer.supported
                ? "No voice input here: use Build or Type"
                : recognizer.denied
                  ? "Mic blocked: use Build or Type"
                : state.pttLive
                  ? "Transmitting... Release"
                  : state.reviewVoice?"Record again":store.tap?"Tap to talk":"Hold to Talk"
            }</span>
          </button>
          <button type="button" class="fs-sidebtn ${store.inputMode === "builder" ? "on" : ""}" data-inmode="builder" ${store.mode==="checkride"?"hidden":""}>Build</button>
          <button type="button" class="fs-sidebtn ${store.inputMode === "type" ? "on" : ""}" data-inmode="type">Type</button>
        </div>
      `;
    }

    dockEl.innerHTML = html;
    actions.replaceChildren();
    const controls=dockEl.querySelector(".fs-controls");
    if(controls)actions.append(controls);
    panel.dataset.phase=step.kind;
    panel.classList.toggle("has-feedback",!!state.feedback);
    panel.classList.toggle("moving",!!state.moving);
    flow.scrollTop=0;
    dockEl.querySelectorAll("details").forEach(d=>d.addEventListener("toggle",()=>{
      if(!d.open || !d.isConnected || !d.matches(":focus-within") || d.offsetHeight>flow.clientHeight) return;
      d.scrollIntoView({block:"nearest"});
    }));
    const progress=main.querySelector("#fs-app");
    progress.style.setProperty("--completed",((state.stepIdx+Number(state.waitingForContinue))/run.steps.length*100)+"%");

    dockEl.querySelectorAll("[data-alt]").forEach(btn=>btn.onclick=()=>{
      state.editHeard=true;
      handlePilotTransmission(state.alternatives[+btn.dataset.alt],true);
    });
    // Bind dock listeners
    const skipAnimBtn = actions.querySelector("#fs-skip-anim");
    if (skipAnimBtn) {
      skipAnimBtn.addEventListener("click", () => scene3d.skipAnimation());
    }

    const autoBtn = dockEl.querySelector("#fs-autotune");
    if (autoBtn && freqNeeded) {
      autoBtn.addEventListener("click", () => { audio.unlock(); tuneFreq(freqNeeded.freq); });
    }

    const hintBtn = dockEl.querySelector("#fs-hint-btn");
    if (hintBtn) {
      const helpPanel = dockEl.querySelector("#fs-call-help");
      const details = helpPanel.querySelector("details");
      const stopExample = () => { if(exampleButton?.dataset.playing) audio.stop(); };
      details?.addEventListener("toggle", () => { if(!details.open) stopExample(); });
      hintBtn.addEventListener("click", () => {
        // Toggle in place so opening help never replaces a draft or a Build selection.
        state.showHint = helpPanel.hidden;
        helpPanel.hidden = !state.showHint;
        hintBtn.setAttribute("aria-expanded", String(state.showHint));
        hintBtn.querySelector("span").textContent = state.showHint ? "Hide "+helpLabel.toLowerCase() : helpLabel;
        if (state.showHint) {
          helpPanel.scrollIntoView({block:"nearest"});
        } else {
          stopExample();
          if(details) details.open = false;
        }
      });
    }

    function bindPlayback(exampleButton,text){
      if(!exampleButton)return;
      const label=exampleButton.textContent;
      exampleButton.onclick=async()=>{
        if(exampleButton.dataset.playing){audio.stop();return}
        if(receiving){showToast("Wait for the radio call to finish.");return}
        if(audio.isMuted()){showToast("Unmute in the ••• menu to hear an example.");return}
        exampleButton.dataset.playing="1";
        exampleButton.textContent="Stop";
        audio.unlock();
        await audio.speak({text:spokenPilotCall(text,callsign),role:"pilot",speed:store.rate,clean:true,onNoVoice:()=>showToast("No voice available. Follow the written example.")});
        delete exampleButton.dataset.playing;
        exampleButton.textContent=label;
        };
    }
    const exampleButton=dockEl.querySelector("#hear-example");
    bindPlayback(exampleButton,step.hint);
    const editHeardBtn = dockEl.querySelector("#fs-edit-heard");
    if (editHeardBtn) {
      editHeardBtn.addEventListener("click", () => {
        state.editHeard = true;
        state.waitingForContinue=false;
        if(state.pendingExchange)audio.stop();
        state.pendingExchange=null;
        state.feedback = null;
        renderDock();
        setTimeout(() => dockEl.querySelector("#fs-type-in")?.focus(), 20);
      });
    }

    const listenNext = actions.querySelector("#fs-listen-next");
    if (listenNext) {
      listenNext.disabled=!!wrongFreq;
      listenNext.addEventListener("click", async () => {
        audio.unlock();
        if (tapToPlay) {
          playBroadcast(step.broadcast);
          renderDock();
          return;
        }
        if (receiving) {
          listenNext.disabled=true;
          listenNext.textContent="Listening…";
          if (!await waitForRadio() || !listenNext.isConnected) return;
        }
        clearTimeout(speakerReturnTimer);
        activeSpeakerMsg = null;
        scene3d.clearSpeakerFocus();
        miniGps.setActiveSpeaker(null);
        if (fullDiagInstance) fullDiagInstance.setActiveSpeaker(null);
        if (step.autoTuneNext) tuneFreq(step.autoTuneNext, { quiet: true });
        enterStep(state.stepIdx + 1);
      });
    }
    const listenReplay = actions.querySelector("#fs-listen-replay");
    if (listenReplay && step.broadcast) {
      listenReplay.disabled=!!wrongFreq;
      listenReplay.addEventListener("click", () => { audio.unlock(); playBroadcast(step.broadcast); });
    }

    const retryBtn = actions.querySelector("#fs-retry-btn");
    if (retryBtn) retryBtn.addEventListener("click", () => { audio.unlock(); retryCurrentStep(); });
    const contBtn = actions.querySelector("#fs-continue-btn");
    if (contBtn) contBtn.addEventListener("click", () => {
      audio.unlock();
      if (state.pendingExchange) {
        contBtn.disabled=true;
        contBtn.textContent="Listening…";
      }
      proceedFromPassedStep();
    });

    if (step.kind === "taxi" && !state.moving) {
      const shuffledChoices = shuffleWithSeed(step.choices, `${meta.id}-${step.id}-${weather.atisCode}`);
      dockEl.querySelectorAll("[data-taxi-idx]").forEach((btn) => {
        btn.addEventListener("click", () => handleTaxiChoice(shuffledChoices[+btn.dataset.taxiIdx]));
      });
    }

    actions.querySelectorAll("[data-inmode]").forEach((b) => {
      b.addEventListener("click", () => {
        const want = b.dataset.inmode;
        state.reviewVoice=false;
        store.inputMode = store.inputMode === want ? (recognizer.supported ? "ptt" : "builder") : want;
        saveStore(store);
        renderDock();
        if (store.inputMode === "type") {
          setTimeout(() => dockEl.querySelector("#fs-type-in")?.focus(), 20);
        }
      });
    });

    if(building){
      const host=dockEl.querySelector(".fs-builder"),tx=actions.querySelector("#fs-tx-b");
      function refreshBuilder(keyboard){
        if(host.querySelector("[data-playing]"))audio.stop();
        host.innerHTML=buildPanel(step,slots);
        tx.disabled=!slots.every((_,i)=>state.selectedSlots[i]);
        bindPlayback(host.querySelector("#hear-built"),assemble(slots,state.selectedSlots));
        if(keyboard)host.querySelector(".rd-slot-lab").focus({preventScroll:true});
        const area=host.querySelector(".rd-slot-opts")||host.querySelector(".fs-builder-prev");
        area?.scrollIntoView({block:"nearest"});
      }
      host.onclick=e=>{
        const button=e.target.closest("button");
        if(!button || button.id==="hear-built")return;
        if(button.id==="fs-clear-b"){
          state.selectedSlots={};
          state.buildIndex=0;
        }else if(button.dataset.revise!=null)state.buildIndex=+button.dataset.revise;
        else if(button.dataset.slot!=null){
          state.selectedSlots[button.dataset.slot]=button.dataset.val;
          const next=slots.findIndex((_,i)=>!state.selectedSlots[i]);
          state.buildIndex=next<0?slots.length:next;
        }
        if(state.feedback){
          state.feedback=null;
          renderDock();
          dockEl.querySelector(".rd-slot-opts,.fs-builder-prev")?.scrollIntoView({block:"nearest"});
          return;
        }
        refreshBuilder(e.detail===0);
      };
      bindPlayback(host.querySelector("#hear-built"),assemble(slots,state.selectedSlots));
      tx.onclick=()=>{audio.unlock();handlePilotTransmission(assemble(slots,state.selectedSlots),false,slots)};
    }

    const typeForm = dockEl.querySelector("#fs-type-form");
    if (typeForm) {
      typeForm.addEventListener("submit", (e) => {
        e.preventDefault();
        audio.unlock();
        const val = dockEl.querySelector("#fs-type-in").value.trim();
        if(!val)return;
        const review=state.reviewVoice;
        state.reviewVoice=false;
        state.voiceDraft = val;
        handlePilotTransmission(val,review);
      });
    }

    const pttBtn = actions.querySelector("#fs-ptt-btn");
    if (pttBtn && recognizer.supported && !recognizer.denied) {
      const beginPtt = async (e) => {
        e.preventDefault();
        if (state.pttLive) return;
        if(exampleButton?.dataset.playing) audio.stop();
        if (receiving && !audio.isMuted()) {showToast("Frequency busy. Listen for the end of the call.");return}
        audio.unlock();
        if (!checkCorrectFreq(step)) return;
        if (store.inputMode !== "ptt") {
          store.inputMode = "ptt";
          saveStore(store);
        }
        state.alternatives = [];
        state.clip=null;

        dockEl.querySelector(".fs-review-call")?.remove();
        state.reviewVoice=false;
        state.pttLive = true;
        state.pttReleased = false;
        state.voiceDraft = "";
        state.feedback = null;
        state.editHeard = false;
        let gotEnd = false;
        state.pttFinish = (text,localResult) => {
          if (gotEnd || currentStep() !== step || !dockEl.isConnected) return;
          gotEnd = true;
          state.clip=clips.stop() || state.clip;
          audio.setMicActive(false);
          const t = (text || state.voiceDraft || "").trim();
          if (localResult?.clip && t)state.clip=clips.keep(localResult.clip);
          if (t) handlePilotTransmission(t,true,null,localResult);
          else { showToast("Didn't catch that. Hold the button, talk, then let go."); renderDock(); }
        };
        ledEl.className = "rd-com-led tx";
        audio.playKeyDown();
        pttBtn.classList.add("live");
        audio.setMicActive(true);
        if(store.record && !recognizer.local) {
          pttBtn.querySelector("span:last-child").textContent="Starting mic…";
          await clips.begin(pttBtn,()=>showToast("Local replay unavailable. Voice grading remains on."));
          if(!state.pttLive || !pttBtn.isConnected || gotEnd) return;
        }
        const label=pttBtn.querySelector("span:last-child");
        const listening=()=>{label.textContent=store.tap?"Tap to finish":"Listening… Release"};
        if(recognizer.local)label.textContent="Starting mic…";else listening();
        recognizer.start({
          hints:recognizer.local?[]:speechHints(airport,callsign),
          keepClip:store.record,
          onReady:listening,
          onEnd: (best, alternatives, localResult) => {
            if (!dockEl.isConnected || currentStep() !== step) return;
            state.alternatives = alternatives || [];
            if (state.pttLive) { state.pttLive = false; ledEl.className = "rd-com-led"; }
            if (state.pttFinish) state.pttFinish(best,localResult);
          },
          onInterim: (txt) => {
            state.voiceDraft = txt;
            let d = dockEl.querySelector("#fs-draft");
            if (!d && txt) {
              d = document.createElement("div");
              d.id = "fs-draft";
              d.className = "fs-draft";
              dockEl.insertBefore(d, dockEl.querySelector(".fs-cue"));
            }
            if (d) d.textContent = txt ? `"${txt}"` : "Listening...";
          },
          onError: (err) => {
            clips.stop();
            audio.setMicActive(false);
            state.pttLive = false;
            state.pttFinish = null;
            ledEl.className = "rd-com-led";
            if (recognizer.denied) {
              store.inputMode = "builder";
              showToast("Microphone is blocked, so we switched to Build. You can allow the mic in your browser settings.");
            } else if(recognizer.local) {
              showToast(({model:"Check aviation recognition in Aircraft & audio, or use Type.",long:"Keep calls under 30 seconds and try again.",early:"Wait for the mic to start, then speak."})[err] || "Couldn’t read this recording. Try again or use Type.");
            } else {
              showToast(err === "network" ? "Speech recognition needs an internet connection. Try Build or Type." : "Didn't catch audio. Try again.");
            }
            renderDock();
          },
        });
      };
      const endPtt = (e) => {
        if (e) e.preventDefault();
        if (!state.pttLive) return;
        state.pttLive = false;
        state.pttReleased = true;
        state.clip=clips.stop();
        if(store.record && !recognizer.isListening()) {
          audio.setMicActive(false);
          ledEl.className="rd-com-led";
          showToast("Wait for the listening indicator before speaking.");
          renderDock();
          return;
        }
        pttBtn.querySelector("span:last-child").textContent="Processing…";
        pttBtn.disabled=true;
        ledEl.className = "rd-com-led";
        recognizer.stop();
        audio.playSquelchTail(0.11);
        if(recognizer.local)return;
        // iOS delivers the final words only after stop(); wait for onEnd, but never longer than 1.6 s.
        const fin = state.pttFinish;
        setTimeout(() => { if (fin && state.pttFinish === fin) fin(state.voiceDraft); }, 1600);
      };
      pttBtn.addEventListener("pointerdown", e=>{
        if (store.tap && state.pttLive) return endPtt(e);
        if (e.isTrusted) pttBtn.setPointerCapture(e.pointerId);
        beginPtt(e);
      });
      pttBtn.addEventListener("pointerup", e=>{if(!store.tap) endPtt(e)});
      pttBtn.addEventListener("pointercancel", endPtt);
      pttBtn.addEventListener("pointerleave", (e) => { if (!store.tap && state.pttLive && e.buttons === 0) endPtt(e); });
    }
  }

  // Desktop keyboard shortcuts
  const onKeyDown = (e) => {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if(e.code==="Escape" && toolsMenu.open){toolsMenu.open=false;return}
    if (e.code === "Escape" && state.modal) { closeModal(); return; }
    if (state.modal || toolsMenu.open) return;
    if (e.code === "KeyR" && state.lastAtc) {
      e.preventDefault();
      audio.unlock();
      if(!state.pendingExchange?.speaking && !(state.pendingExchange?.busy && currentStep()?.replyPath)) playBroadcast(state.lastAtc, { alert: state.atcAlert });
    } else if (e.code === "KeyM") {
      e.preventDefault();
      state.modal === "diagram" ? closeModal() : openModal("diagram");
    } else if (e.code === "Space" && !e.repeat) {
      const ptt = actions.querySelector("#fs-ptt-btn");
      if (ptt && !ptt.disabled) {
        e.preventDefault();
        ptt.dispatchEvent(new PointerEvent("pointerdown"));
      }
    }
  };
  const onKeyUp = (e) => {
    if (e.code === "Space" && state.pttLive) {
      const ptt = actions.querySelector("#fs-ptt-btn");
      if (ptt) {
        e.preventDefault();
        ptt.dispatchEvent(new PointerEvent("pointerup"));
      }
    }
  };
  const cancelMic=()=>{
    if(!state.pttLive)return;
    renderDock();
    showToast("Microphone paused. Try that call again.");
  };
  window.addEventListener("blur",cancelMic);
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup", onKeyUp);

  activeCleanup = () => {
    window.removeEventListener("blur",cancelMic);
    clearInterval(syncInterval);
    clearTimeout(speakerReturnTimer);
    document.removeEventListener("keydown", onKeyDown);
    document.removeEventListener("keyup", onKeyUp);

    scene3d.destroy();
  };

  async function finishMission() {
    if (receiving) {
      actions.replaceChildren();
      dockEl.innerHTML='<div class="fs-controls"><span class="label">Receiving final call…</span><button class="fs-sidebtn" id="skip-last">Skip audio</button></div>';
      dockEl.querySelector("#skip-last").onclick=()=>audio.stop();
      if (!await waitForRadio()) return;
    }
    if (meta===journey && !single) return startMission(secondLeg,null,null,state);
    clearActive();
    hubBtn.hidden = false;
    audio.playAlert("ok");

    const scores = state.attempts.map(a=>a.score);
    const avgScore = scores.length
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : 100;

    const first = state.attempts.filter((a,i,list)=>list.findIndex(b=>a.step===b.step)===i);
    for (const attempt of first) {
      const key=meta.id+"/"+attempt.step;
      store.weak=store.weak.filter(k=>k!==key);
      if (attempt.score<100 && !meta.isRandom) store.weak.push(key);
    }
    if ((!meta.isRandom || meta.situation) && !single) {
      if(!meta.situation) store.resume=null;
      const prev = store.missions[meta.id] || {};
      store.missions[meta.id] = {
        done: true,
        bestScore: Math.max(prev.bestScore || 0, avgScore),
        clean: Boolean(prev.clean || state.incursions === 0 && !state.attempts.some(a=>a.critical)),
        lastAt: Date.now(),
      };
      saveStore(store);
    }

    saveStore(store);
    const ordered = meta.situation?situations:course;
    const curIdx = ordered.findIndex((m) => m.id === meta.id);
    const nextMeta = curIdx >= 0 ? ordered[(curIdx + 1) % ordered.length] : null;
    window.scrollTo(0,0);
    const tips = [...new Set([...state.tipsCollected,...state.attempts.flatMap(a=>a.notes)])];
    const seenT = new Set();

    main.innerHTML = `
      <div class="rd-debrief">
        <span class="label rd-debrief-label">${esc(airport.id)} · ${esc(meta.badge)} · Debrief</span>
        <h1 class="ul rd-debrief-h">${single?"Call complete.":state.incursions === 0 && !state.attempts.some(a=>a.critical) ? "Clean flight." : "Mission complete."}</h1>
        <p class="dim mt" style="font-size:18px">${esc(plan.text(meta.title))} flown as <b>${esc(callsign.displayFull)}</b> (${store.realism === "real" ? "real-world pace" : "guided"}${state.tngCount ? ` · ${state.tngCount} touch-and-go${state.tngCount > 1 ? "s" : ""}, then a full stop` : ""}).</p>

        <div class="rd-stats">
          <div class="rd-stat ${avgScore >= 85 ? "ok" : ""}">
            <span class="label">Average call score</span>
            <b>${avgScore}%</b>
          </div>
          <div class="rd-stat ${state.incursions === 0 && !state.attempts.some(a=>a.critical) ? "ok" : "warn"}">
            <span class="label">Movement alerts</span>
            <b>${state.incursions}</b>
          </div>
          <div class="rd-stat">
            <span class="label">Calls logged</span>
            <b>${state.radioLog.filter((x) => x.kind === "pilot").length}</b>
          </div>
        </div>

        <div class="btns rd-restart-row"><button class="btn" id="restart-top">${single?"Repeat call":"Restart lesson"}</button><button class="btn" id="return-top">Flight library</button></div>
        <div class="rd-card">
          <span class="label">Radio notes</span>
          <p class="rd-score-note">Your score averages all attempts. Correcting a transcript replaces that attempt. For voice calls, we check the runway number and side. The way your device writes the digits costs no points.</p>
          ${tips.length
            ? `<ul class="rd-tips-list">${tips.map((t) => `<li>${termify(t, seenT)}</li>`).join("")}</ul>`
            : `<p style="margin:0;color:var(--ink2)">No safety flags and clean readbacks. Try a random flight at real-world pace next.</p>`
          }
        </div>

        <section class="rd-review"><h2>Skills on first attempts</h2>
          ${skillReport(first)}
          <a class="btn" href="../#/lesson/rc1">Review radio fundamentals ↗</a>
        </section>
        <section class="rd-review"><h2>Call review</h2><p class="dim">${first.filter(a=>a.passed).length} of ${first.length} calls accepted on your first try.</p>
          ${state.attempts.map((a,i)=>`<details class="rd-prefs"><summary>Call ${i+1} · ${a.score}% · ${esc(a.checks.find(c=>!c.ok)?.label || (a.passed?"Accepted":"Review"))}</summary>
          <p>${esc(a.text)}</p>
          ${a.clip?`<audio controls hidden preload="none" data-clip="${a.clip}"></audio>`:""}${a.original!==a.text?`<p class="dim">Original transcript · ${esc(a.original)}</p>`:""}
          <p class="label">Example</p><p>${esc(spokenExample(a.example))}</p>
          <div class="rd-checks">${a.checks.map(c=>`<span class="rd-chk ${c.ok?"ok":"miss"}">${c.ok?"✓":"×"} ${esc(c.label)}</span>`).join("")}</div>
          ${!meta.isRandom?`<button class="btn" data-repeat="${i}">Practice this call</button>`:""}</details>`).join("")}
        </section>
        <div class="btns mt" style="margin-top:28px">
          ${single ? `<button class="btn pri" id="repeat-single">Repeat call</button>` : meta.isRandom
            ? `<button type="button" class="btn pri arrow" id="rd-next-rand">${meta.situation?"Next random situation":"Generate another random flight"}</button>`
            : `<button type="button" class="btn pri arrow" id="rd-next-m">Next: ${esc(runwayPlan(nextMeta.airportId,store.runways).text(nextMeta.title))}</button>`
          }
          <button type="button" class="btn" id="rd-replay-m">Restart lesson</button>
          <button type="button" class="btn ghost" id="rd-back-hub">All missions</button>
        </div>
      </div>
    `;

    main.querySelector("#restart-top").onclick=restartLesson;
    const back = main.querySelector("#return-top");
    if (meta.fromLab) back.textContent = "Back to Flight Lab";
    back.onclick = meta.fromLab ? returnToLab : renderHub;
    main.querySelectorAll("[data-clip]").forEach(player=>clips.attach(player,+player.dataset.clip));
    main.querySelectorAll("[data-repeat]").forEach(btn=>btn.onclick=()=>{
      const a=state.attempts[+btn.dataset.repeat];
      startMission(meta===secondLeg && !a.arrival?journey:meta,null,a.step);
    });
    const nextRandBtn = main.querySelector("#rd-next-rand");
    if (nextRandBtn) {
      if(meta.situation) main.querySelector(".rd-restart-row").prepend(nextRandBtn);
      nextRandBtn.addEventListener("click", () => {
        if(meta.situation) return startRandomSituation();
        const nm = generateRandomMission(meta.randomScope || "any");
        nm.randomScope = meta.randomScope || "any";
        startMission(nm);
      });
    }
    if (single) {main.querySelector("#repeat-single").onclick=restartLesson;main.querySelector("#rd-replay-m").hidden=true;}
    const nextMBtn = main.querySelector("#rd-next-m");
    if (nextMBtn && nextMeta) {
      nextMBtn.addEventListener("click", () => startMission(nextMeta));
    }
    main.querySelector("#rd-replay-m").onclick=restartLesson;
    main.querySelector("#rd-back-hub").addEventListener("click", () => renderHub());
  }

  // Read-only hook for automated tests (tests/radio-v7.mjs).
  window.__rd = { get step() { return currentStep(); }, state, run, meta, airport, scene: scene3d };
  // Match by ID across curriculum changes. Pre-ID saves used only the index.
  const savedSteps=resume && !resume.stepId && airport.type==="towered"
    ? run.steps.filter(s=>!(["departure-info","copy-departure","approach-code","readback-entry","ack-parking"].includes(s.id)
      || (s.id==="atis" && !meta.arrival && meta.id!=="sqr-cold-dep")
      || (s.id==="readback-tower-ho" && meta.id==="sqr-standby-trap"))) : null;
  const savedId=resume?.stepId || savedSteps?.[resume.stepIdx]?.id;
  enterStep(savedId?Math.max(0,run.steps.findIndex(s=>s.id===savedId)):resume?.stepIdx || 0);
  if (resume?.lastAtc && currentStep().kind!=="listen") renderAtcPill();
  if (single && previousMessage && currentStep().kind==="readback") playBroadcast(previousMessage);
}

setMutedUI();
initTermPopovers();
whenUnlocked(() => {
  const url=new URL(location.href);
  const flight=[...MISSION_CATALOG,...situations].find(m=>m.id===url.searchParams.get("flight"));
  if (flight) {
    const lab = Number(url.searchParams.get("lab"));
    const dir = Number(url.searchParams.get("dir")), speed = Number(url.searchParams.get("kt"));
    for (const key of ["flight","lab","dir","kt"]) url.searchParams.delete(key);
    history.replaceState(null,"",url);
    if (flight.situation && flight.airportId === "KSQF" && Number.isInteger(lab) && lab >= 1 && lab <= 36) {
      const runways = {...store.runways, field:lab};
      const weather = randomWeather("KSQF",createAirport("KSQF", runways));
      if (Number.isInteger(dir) && dir > 0 && dir <= 360 && Number.isInteger(speed) && speed > 0 && speed <= 30) {
        weather.windDir=dir;
        weather.windSpd=speed;
      }
      return startMission({...flight,fromLab:true},null,null,null,{runways,weather});
    }
    return startMission(flight);
  }
  renderHub();
});
